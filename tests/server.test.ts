import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateSQLiteDrizzleJson, generateSQLiteMigration } from "drizzle-kit/api";
import { generatePaper } from "@/lib/exam/generator";
import { GRADES } from "@/lib/exam/papers";
import { ALL_SLOTS } from "@/lib/slots";
import { eq } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";

const dir = mkdtempSync(join(tmpdir(), "kc-"));
process.env.DATABASE_URL = "file:" + join(dir, "test.db");
let notices = 0;
function stub(name: string, exports: object) {
  const id = require.resolve(name);
  require.cache[id] = { exports } as NodeJS.Module;
}
stub("server-only", {});
stub("next/cache", { refresh: () => {} });
stub("@/lib/auth", {
  currentSchool: async () => ({ id: "school" }),
  assertAdmin: async () => {},
  currentStudent: async () => ({ id: "0" }),
});
const noop = async () => {};
stub("@/lib/session", {
  setStudentSession: noop,
  clearStudentSession: noop,
  setSchoolSession: noop,
  clearSchoolSession: noop,
  setAdminSession: noop,
  clearAdminSession: noop,
});
stub("@/lib/email/notify", { notifyRegistrations: () => {}, notifySchool: () => {}, notifyExamSubmitted: () => notices++ });
const load = require;
const { db, schema } = load("@/lib/db") as typeof import("@/lib/db");
const { bulkVerifyAction, verifyPaymentAction } = load("@/app/actions/admin") as typeof import("@/app/actions/admin");
const { saveProgressAction } = load("@/app/actions/exam") as typeof import("@/app/actions/exam");
const { finalizeExpiredAttempts } = load("@/lib/exam/server") as typeof import("@/lib/exam/server");
const { bookSlot } = load("@/lib/slots-server") as typeof import("@/lib/slots-server");
const { renderCertificate } = load("@/lib/certificate") as typeof import("@/lib/certificate");
function fdOf(values: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
}
const now = new Date();
const common = { phone: "9000000000", city: "Ludhiana", state: "Punjab", createdAt: now, consentAt: now };
const paper = generatePaper("C3", GRADES[5].paper, 2);
before(async () => {
  const sql = await generateSQLiteMigration(await generateSQLiteDrizzleJson({}), await generateSQLiteDrizzleJson(schema));
  for (const stmt of sql) await db.run(stmt);
  for (let i = 0; i < 110; i++)
    await db.insert(schema.registrations).values({
      ...common,
      id: String(i),
      regNo: "s" + i,
      studentName: "Test",
      pinHash: "x",
      parentName: "Example",
      dob: "2018-01-01",
      grade: "C3",
      paymentStatus: i === 1 ? "verified" : "submitted",
      feeAmount: 499,
      utr: "500000000" + String(i).padStart(3, "0"),
    });
  await db.insert(schema.schools).values({
    ...common,
    id: "school",
    name: "Test",
    code: "S",
    contactName: "test",
    passwordHash: "x",
    email: "a@example.org",
    paymentStatus: "submitted",
    utr: "600000000000",
    feeAmount: 9999,
  });
});
after(() => {
  db.$client.close();
  rmSync(dir, { recursive: true });
});
test("110 concurrent requests get exactly 100 seats", async () => {
  const slot = ALL_SLOTS[0];
  const r = await Promise.all(Array.from({ length: 110 }, (_, i) => bookSlot(String(i), slot, slot.start - 1)));
  assert.equal(r.filter((x) => "ok" in x).length, 100);
});
test("bulk preview, ₹1 student and school, debit, duplicates, exact credit, replay", async () => {
  const fd = new FormData();
  fd.set(
    "utrs",
    "500000000000,CR,1\n600000000000,CREDIT,1.00\n500000000001,CR,499\n500000000002,DEBIT,499\n500000000003,CR,499\n500000000003,CR,499\n500000000004,CREDIT,499.00",
  );
  const preview = await bulkVerifyAction({}, fd);
  assert.equal(preview.rows?.filter((r) => !r.issue).length, 1);
  const status = async (id: string) => (await db.query.registrations.findFirst({ where: eq(schema.registrations.id, id) }))?.paymentStatus;
  assert.equal(await status("4"), "submitted");
  fd.set("intent", "commit");
  await bulkVerifyAction(preview, fd);
  assert.equal(await status("4"), "verified");
  for (const id of ["0", "2", "3"]) assert.equal(await status(id), "submitted");
  assert.equal((await db.query.schools.findFirst())?.paymentStatus, "submitted");
  assert.match((await bulkVerifyAction(preview, fd)).message!, /^0 verified/);
});
const attempt = { grade: "C3", seed: 2, paper: JSON.stringify(paper), startedAt: now, deadlineAt: new Date(+now + 120000) };
test("third exit and flash survive stale save and concurrent auto-submit", async () => {
  await db.insert(schema.attempts).values({ ...attempt, id: "a", registrationId: "0" });
  const answer = { A1: String(paper.sections[0].questions[0].answer) };
  await saveProgressAction("a", answer, 3, 3, ["F1"]);
  await saveProgressAction("a", {}, 2, 2, []);
  await Promise.all([1, 2].map(() => finalizeExpiredAttempts(+now + 180000)));
  const a = await db.query.attempts.findFirst();
  assert.equal(a?.score, 1);
  assert.equal(a?.focusLosses, 3);
  assert.ok(a?.flagged);
  assert.deepEqual(JSON.parse(a!.flashPlayed), ["F1"]);
  assert.equal(notices, 1);
});
test("late approval ranks earlier submission first, updates certificates and logs rerank", async () => {
  for (const id of ["1", "2"])
    await db.insert(schema.attempts).values({
      ...attempt,
      id,
      registrationId: id,
      status: "submitted",
      score: 5,
      maxScore: 5,
      submittedAt: new Date(+now + (id === "1" ? 60000 : 0)),
      timeTakenMs: 10000,
    });
  await db.insert(schema.settings).values({ key: "results_mode", value: "published" });
  await verifyPaymentAction("2");
  const first = await db.query.attempts.findFirst({ where: eq(schema.attempts.id, "2") });
  const second = await db.query.attempts.findFirst({ where: eq(schema.attempts.id, "1") });
  assert.equal(first?.rank, 1);
  assert.equal(first?.award, "champion");
  assert.ok(first?.certNo);
  assert.equal(second?.rank, 2);
  assert.equal(second?.award, "runner_up_1");
  assert.ok((await db.query.settings.findMany()).some((s) => s.key.startsWith("admin:payment-rerank")));
});
test("results night: a burst of views ranks once and an issued certificate number never changes", async () => {
  const { computeResults, rankAllAttempts, resultsLive } = load("@/lib/results") as typeof import("@/lib/results");
  await db.insert(schema.attempts).values({
    ...attempt,
    id: "4",
    registrationId: "4",
    status: "submitted",
    score: 4,
    maxScore: 5,
    submittedAt: now,
    timeTakenMs: 20000,
  });
  await db.run("CREATE TABLE cert_changes (id TEXT, old TEXT, new TEXT)");
  // Every ranking run stamps results_computed_at once, so this counts the runs that really reached the database.
  await db.run("CREATE TABLE stamps (at TEXT)");
  await db.run(
    "CREATE TRIGGER stamped AFTER UPDATE ON settings WHEN new.key = 'results_computed_at' AND new.value <> '0' BEGIN INSERT INTO stamps VALUES (new.value); END",
  );
  const runs = async () => (await db.all<{ n: number }>("SELECT count(*) n FROM stamps"))[0].n;
  await db.run(
    "CREATE TRIGGER cert_changed AFTER UPDATE OF cert_no ON attempts WHEN old.cert_no IS NOT new.cert_no BEGIN INSERT INTO cert_changes VALUES (old.id, old.cert_no, new.cert_no); END",
  );
  const certs = async () => Object.fromEntries((await db.query.attempts.findMany()).filter((a) => a.rank).map((a) => [a.id, a.certNo]));
  const rewritten = async () => (await db.all<{ n: number }>("SELECT count(*) n FROM cert_changes WHERE old IS NOT NULL"))[0].n;

  // Midnight: every first view finds the results stale. One run serves them all.
  await db.update(schema.settings).set({ value: "0" }).where(eq(schema.settings.key, "results_computed_at"));
  const at = Date.now();
  assert.deepEqual(await Promise.all(Array.from({ length: 25 }, () => resultsLive(at))), Array(25).fill(true));
  assert.equal(await runs(), 1);
  const issued = await certs();
  assert.deepEqual(Object.keys(issued).sort(), ["1", "2", "4"]);
  assert.ok(Object.values(issued).every(Boolean));

  // Admin re-runs during a run: the current run plus one shared fresh run.
  await Promise.all(Array.from({ length: 10 }, () => computeResults()));
  assert.equal(await runs(), 3);

  // Two runs that overlap (as two processes would) both read attempt 4 without a number. The first write wins.
  await db.update(schema.attempts).set({ certNo: null }).where(eq(schema.attempts.id, "4"));
  await db.run("DELETE FROM cert_changes");
  await Promise.all([rankAllAttempts(), rankAllAttempts()]);
  const fresh = await db.all<{ n: number }>("SELECT count(*) n FROM cert_changes WHERE id = '4' AND old IS NULL");
  assert.equal(fresh[0].n, 1);
  assert.equal(await rewritten(), 0);
  const later = await certs();
  assert.equal(later["1"], issued["1"]);
  assert.equal(later["2"], issued["2"]);
  await db.run("DROP TRIGGER cert_changed");
  await db.run("DROP TRIGGER stamped");
});
test("Hindi, Punjabi, Tamil and Bengali names embed shaped Noto subsets in PDF", async () => {
  const data = await renderCertificate({
    ...common,
    studentName: "श्रेया ਕੌਰ தமிழ் শ্রী Singh",
    school: null,
    certNo: "TEST",
    award: "champion",
    score: 5,
    maxScore: 5,
    rank: 1,
    grade: "C3",
  });
  const pdf = await PDFDocument.load(data);
  const fonts = pdf.context
    .enumerateIndirectObjects()
    .map(([, o]) => o.toString().slice(0, 300))
    .join(" ");
  for (const script of ["Devanagari", "Gurmukhi", "Tamil", "Bengali"]) assert.ok(fonts.includes(script), script);
});

test("school preview preserves line numbers, warns on discarded contacts and skips impossible dates", async () => {
  const { bulkAddStudentsAction } = load("@/app/actions/school") as typeof import("@/app/actions/school");
  const fd = new FormData();
  fd.set("rows", "Name,DOB,Class\n\nAsha,31/02/2020,1\nDiya,02/12/2007,12,bad,noemail\nDiya,02/12/2007,12");
  const { preview } = await bulkAddStudentsAction({}, fd);
  assert.equal(preview?.[0].number, 3);
  assert.equal(preview?.[0].error, "Invalid calendar date");
  assert.match(preview![1].warning, /Mobile discarded, Email discarded/);
  assert.equal(preview?.[2].error, "Duplicate student");
  assert.equal((await db.query.registrations.findMany()).length, 110);
});

test("bank CSV accepts quoted exact credits, reports physical row numbers and rejects ambiguous inputs", async () => {
  const fd = new FormData();
  fd.set(
    "utrs",
    [
      '\ufeff"UTR","Direction","Amount"',
      "",
      '"500000000005", "cr", "₹ 499.00"   ',
      '600000000000,CREDIT,"INR 9,999.00"',
      "500000000006,DR,499",
      "500000000007,CR,4,99",
      '500000000008,CR,"4,99"',
      "500000000009,CR,499.01",
      "500000000010,CR,499 INR",
      '"500000000010",CREDIT,₹499',
      "500000000011,CR,-499",
      "500000000012,CR,499.001",
      "500000000013,CR,1,499",
    ].join("\r\n"),
  );
  const preview = await bulkVerifyAction({}, fd);
  assert.deepEqual(
    preview.rows?.filter((r) => !r.issue).map((r) => r.number),
    [3, 4],
  );
  assert.match(preview.rows![3].issue, /UTR,Direction,Amount/);
  assert.equal((await db.query.schools.findFirst())?.paymentStatus, "submitted");
  fd.set("intent", "commit");
  assert.match((await bulkVerifyAction(preview, fd)).message!, /^2 verified/);
  assert.equal((await db.query.schools.findFirst())?.paymentStatus, "verified");
  assert.match((await bulkVerifyAction(preview, fd)).message!, /^0 verified/);
  for (const header of ["UTR,Direction,Balance", '"bad quote']) {
    fd.set("utrs", header + "\n500000000006,CR,499");
    assert.ok((await bulkVerifyAction({}, fd)).rows?.every((r) => r.issue));
  }
});

test("a preview exception cannot turn into a new approval at commit time", async () => {
  const fd = new FormData();
  fd.set("utrs", "700000000014,CR,499");
  const preview = await bulkVerifyAction({}, fd);
  assert.equal(preview.rows?.[0].issue, "No pending match");
  await db.update(schema.registrations).set({ utr: "700000000014" }).where(eq(schema.registrations.id, "14"));
  fd.set("intent", "commit");
  assert.match((await bulkVerifyAction(preview, fd)).message!, /^0 verified/);
});

test("free invite links: concurrent sign-ups never exceed the uses; off or expired links charge nothing and save nothing", async () => {
  const { createInviteAction, setInviteDisabledAction } = load("@/app/actions/admin") as typeof import("@/app/actions/admin");
  const { registerAction } = load("@/app/actions/student") as typeof import("@/app/actions/student");
  const created = await createInviteAction({}, fdOf({ label: "Sunrise Academy", maxUses: "2" }));
  assert.ok(created.ok, created.message);
  const code = new URL(created.link!).searchParams.get("invite")!;
  const invite = (await db.query.invites.findFirst({ where: eq(schema.invites.code, code) }))!;

  const signUp = async (i: number, extra: Record<string, string>) => {
    const fd = fdOf({
      studentName: `Invite Kid ${i}`,
      dob: "2018-06-01",
      grade: "C3",
      parentName: "Parent",
      phone: `91000000${String(i).padStart(2, "0")}`,
      email: `kid${i}@example.org`,
      city: "Ludhiana",
      state: "Punjab",
      pin: "123456",
      pinConfirm: "123456",
      consent: "on",
      ...extra,
    });
    try {
      return await registerAction({}, fd);
    } catch (e) {
      if (String((e as { digest?: string }).digest).startsWith("NEXT_REDIRECT")) return { ok: true };
      throw e;
    }
  };

  // Three parents open a two-use link at the same moment.
  const results = await Promise.all([1, 2, 3].map((i) => signUp(i, { invite: code.toLowerCase() })));
  assert.equal(results.filter((r) => r.ok).length, 2);
  assert.match(results.find((r) => !r.ok)!.message!, /fully used/);
  const free = await db.query.registrations.findMany({ where: eq(schema.registrations.inviteId, invite.id) });
  assert.equal(free.length, 2);
  for (const r of free) {
    assert.equal(r.feeAmount, 0);
    assert.equal(r.paymentStatus, "verified");
    assert.ok(r.paymentVerifiedAt);
    assert.equal(r.paymentNote, "Free invite: Sunrise Academy");
  }
  assert.equal((await db.query.invites.findFirst({ where: eq(schema.invites.id, invite.id) }))?.used, 2);

  // A switched-off link and an expired link save nothing. A made-up code too.
  const second = await createInviteAction({}, fdOf({ label: "Group", maxUses: "5" }));
  const code2 = new URL(second.link!).searchParams.get("invite")!;
  const id2 = (await db.query.invites.findFirst({ where: eq(schema.invites.code, code2) }))!.id;
  await setInviteDisabledAction(id2, true);
  assert.match((await signUp(4, { invite: code2 })).message!, /switched off/);
  await setInviteDisabledAction(id2, false);
  await db.update(schema.invites).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(schema.invites.id, id2));
  assert.match((await signUp(5, { invite: code2 })).message!, /expired/);
  assert.match((await signUp(6, { invite: "NOTAREALCODE" })).message!, /not valid/);
  assert.equal((await db.query.invites.findFirst({ where: eq(schema.invites.id, id2) }))?.used, 0);
  for (const i of [4, 5, 6]) assert.equal(await db.query.registrations.findFirst({ where: eq(schema.registrations.studentName, `Invite Kid ${i}`) }), undefined);

  // Without an invite the normal fee check still applies.
  assert.match((await signUp(7, { quote: "0" })).message!, /Pricing has changed/);
});
