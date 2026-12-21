import "server-only";
import { and, eq, inArray, isNotNull, ne, or, sql } from "drizzle-orm";
import { site, times } from "./config";
import { randomCode } from "./crypto";
import { db, schema } from "./db";
import type { Award } from "./db/schema";
import { finalizeExpiredAttempts } from "./exam/server";
import { getResultsMode, getSetting, setSetting } from "./settings";

export type RankedRow = {
  attemptId: string;
  regNo: string;
  studentName: string;
  city: string;
  state: string;
  school: string | null;
  grade: string;
  score: number;
  maxScore: number;
  timeTakenMs: number;
  rank: number;
  award: Award;
  certNo: string;
};

function awardFor(rank: number, score: number, max: number): Award {
  const pct = max ? score / max : 0;
  if (score > 0 && rank === 1) return "champion";
  if (score > 0 && rank === 2) return "runner_up_1";
  if (score > 0 && rank === 3) return "runner_up_2";
  if (pct >= 0.9) return "distinction";
  if (pct >= 0.75) return "merit";
  return "participation";
}

export type ComputeSummary = { ranked: number; categories: number };

/**
 * One ranking run at a time in this server process. Results night is the risk: the first page views after the
 * reveal all find the results stale at the same moment. Kept on globalThis because Next can load this module
 * more than once (pages, route handlers and server actions).
 */
type RunState = { running?: Promise<ComputeSummary>; next?: Promise<ComputeSummary> };
const g = globalThis as unknown as { __kudosResultsRun?: RunState };
const runState = (g.__kudosResultsRun ??= {});

/**
 * Ranks every submitted attempt whose payment is verified, separately for each class.
 * Order: score desc, then time taken asc, then submission time asc. Idempotent.
 *
 * A call made while a run is in progress waits for that run and then for one fresh run, which it shares with
 * every other caller that arrived meanwhile. So admin actions and payment re-ranks always see data at least as
 * new as their call, and a burst of calls costs at most two runs.
 */
export function computeResults(): Promise<ComputeSummary> {
  if (!runState.running) {
    runState.running = rankAllAttempts().finally(() => {
      runState.running = undefined;
    });
    return runState.running;
  }
  runState.next ??= runState.running
    .catch(() => {})
    .then(() => {
      runState.next = undefined;
      return computeResults();
    });
  return runState.next;
}

/**
 * The ranking run itself. All of its writes (ranks, awards, certificate numbers, clearing ineligible ranks and
 * the computed-at stamp) go in one transaction, so nobody sees half-updated standings. A certificate number is
 * written only if the attempt has none, so it never changes once issued, even if two runs overlap (another
 * process). Use computeResults(); this is exported for tests.
 */
export async function rankAllAttempts(): Promise<ComputeSummary> {
  const now = Date.now();
  await finalizeExpiredAttempts(now);

  const rows = await db
    .select({
      id: schema.attempts.id,
      grade: schema.attempts.grade,
      score: schema.attempts.score,
      maxScore: schema.attempts.maxScore,
      timeTakenMs: schema.attempts.timeTakenMs,
      submittedAt: schema.attempts.submittedAt,
      certNo: schema.attempts.certNo,
    })
    .from(schema.attempts)
    .innerJoin(schema.registrations, eq(schema.registrations.id, schema.attempts.registrationId))
    .where(and(eq(schema.attempts.status, "submitted"), eq(schema.registrations.paymentStatus, "verified")));

  const byCat = new Map<string, typeof rows>();
  for (const r of rows) {
    const k = r.grade;
    if (!byCat.has(k)) byCat.set(k, []);
    byCat.get(k)!.push(r);
  }

  const eligibleIds: string[] = [];
  const updates: { id: string; rank: number; award: Award; certNo: string }[] = [];
  for (const list of byCat.values()) {
    list.sort(
      (a, b) =>
        (b.score ?? 0) - (a.score ?? 0) ||
        (a.timeTakenMs ?? 0) - (b.timeTakenMs ?? 0) ||
        (a.submittedAt?.getTime() ?? Infinity) - (b.submittedAt?.getTime() ?? Infinity) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
    for (const [i, r] of list.entries()) {
      const rank = i + 1;
      const award = awardFor(rank, r.score ?? 0, r.maxScore ?? 0);
      const certNo = r.certNo ?? `${site.certPrefix}-${randomCode(7)}`;
      updates.push({ id: r.id, rank, award, certNo });
      eligibleIds.push(r.id);
    }
  }

  // Clear ranks for anything no longer eligible (disqualified, payment rejected…).
  const stale = await db
    .select({ id: schema.attempts.id })
    .from(schema.attempts)
    .where(or(isNotNull(schema.attempts.rank), isNotNull(schema.attempts.award)));
  const eligible = new Set(eligibleIds);
  const toClear = stale.map((s) => s.id).filter((id) => !eligible.has(id));

  // One transaction, one round-trip. coalesce keeps a certificate number that is already issued.
  // The computed-at stamp goes first only to satisfy batch()'s non-empty tuple type; order inside it is irrelevant.
  await db.batch([
    db
      .insert(schema.settings)
      .values({ key: "results_computed_at", value: String(now) })
      .onConflictDoUpdate({ target: schema.settings.key, set: { value: String(now) } }),
    ...updates.map((u) =>
      db
        .update(schema.attempts)
        .set({ rank: u.rank, award: u.award, certNo: sql`coalesce(${schema.attempts.certNo}, ${u.certNo})` })
        .where(eq(schema.attempts.id, u.id)),
    ),
    ...(toClear.length
      ? [db.update(schema.attempts).set({ rank: null, award: null }).where(inArray(schema.attempts.id, toClear))]
      : []),
  ]);
  return { ranked: eligibleIds.length, categories: byCat.size };
}

/** Are results visible to the public right now? Computes them lazily on first view after the reveal time. */
export async function resultsLive(now: number) {
  const mode = await getResultsMode();
  if (mode === "hidden") return false;
  const live = mode === "published" || now >= times.resultsAt;
  if (!live) return false;
  // A page view that finds a run in progress waits for it instead of starting another. The check and the start
  // happen with no await in between, so the first stale view starts the only run and the rest join it.
  for (let i = 0; i < 3; i++) {
    const computedAt = Number((await getSetting("results_computed_at")) ?? 0);
    if (computedAt && computedAt >= Math.min(now, times.examEnd)) return true;
    const running = runState.running;
    if (!running) {
      await computeResults();
      return true;
    }
    await running.catch(() => {});
  }
  await computeResults();
  return true;
}

export async function rankedResults(): Promise<RankedRow[]> {
  const rows = await db
    .select({
      attemptId: schema.attempts.id,
      regNo: schema.registrations.regNo,
      studentName: schema.registrations.studentName,
      city: schema.registrations.city,
      state: schema.registrations.state,
      school: schema.registrations.school,
      grade: schema.attempts.grade,
      score: schema.attempts.score,
      maxScore: schema.attempts.maxScore,
      timeTakenMs: schema.attempts.timeTakenMs,
      rank: schema.attempts.rank,
      award: schema.attempts.award,
      certNo: schema.attempts.certNo,
    })
    .from(schema.attempts)
    .innerJoin(schema.registrations, eq(schema.registrations.id, schema.attempts.registrationId))
    .where(and(isNotNull(schema.attempts.rank), ne(schema.attempts.status, "disqualified")));
  return rows
    .map((r) => ({
      ...r,
      score: r.score ?? 0,
      maxScore: r.maxScore ?? 0,
      timeTakenMs: r.timeTakenMs ?? 0,
      rank: r.rank ?? 0,
      award: (r.award ?? "participation") as Award,
      certNo: r.certNo ?? "",
    }))
    .sort((a, b) => a.rank - b.rank);
}

export async function certificateByNo(certNo: string) {
  const rows = await db
    .select({
      certNo: schema.attempts.certNo,
      award: schema.attempts.award,
      rank: schema.attempts.rank,
      score: schema.attempts.score,
      maxScore: schema.attempts.maxScore,
      grade: schema.attempts.grade,
      status: schema.attempts.status,
      studentName: schema.registrations.studentName,
      school: schema.registrations.school,
      city: schema.registrations.city,
      state: schema.registrations.state,
      regNo: schema.registrations.regNo,
    })
    .from(schema.attempts)
    .innerJoin(schema.registrations, eq(schema.registrations.id, schema.attempts.registrationId))
    .where(eq(schema.attempts.certNo, certNo.trim().toUpperCase()))
    .limit(1);
  const r = rows[0];
  if (!r || !r.award || r.status === "disqualified") return null;
  return r;
}

/** Rebuild the complete standings so newly eligible entries also move the old podium. */
export async function paymentResultsChanged(ids: string[]) {
  if (!ids.length) return;
  const mode = await getResultsMode();
  if (mode === "hidden" || (mode === "auto" && Date.now() < times.resultsAt)) return;
  await setSetting("results_computed_at", "0");
  const result = await computeResults();
  await setSetting(`admin:payment-rerank:${Date.now()}:${randomCode(6)}`, JSON.stringify({ ids, ...result }));
}
