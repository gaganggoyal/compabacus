"use server";

import { and, eq, inArray, ne } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { parseStatement } from "@/lib/bank-statement";
import { assertAdmin } from "@/lib/auth";
import { encryptPin, hashSecret, randomCode, randomDigits, safeEqual } from "@/lib/crypto";
import { db, schema } from "@/lib/db";
import { notifyRegistrations, notifySchool, pendingResultEmails, sendResultEmails } from "@/lib/email/notify";
import { syncSchoolStudents } from "@/lib/schools";
import { EMAIL_RE, deliver, emailSettings } from "@/lib/email/send";
import { testEmail } from "@/lib/email/templates";
import { computeResults, paymentResultsChanged, resultsLive } from "@/lib/results";
import { inviteLink } from "@/lib/invites";
import { clearAdminSession, setAdminSession } from "@/lib/session";
import { type ResultsMode, setSetting } from "@/lib/settings";

export async function adminLoginAction(_prev: { message?: string }, formData: FormData): Promise<{ message?: string }> {
  const pw = String(formData.get("password") ?? "");
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || expected.length < 8) {
    return { message: "ADMIN_PASSWORD is not configured (min 8 characters)." };
  }
  // Small fixed delay blunts brute-force attempts.
  await new Promise((r) => setTimeout(r, 400));
  if (!safeEqual(pw, expected)) return { message: "Incorrect password." };
  await setAdminSession();
  redirect("/admin");
}

export async function adminLogoutAction() {
  await clearAdminSession();
  redirect("/admin/login");
}

export async function verifyPaymentAction(registrationId: string) {
  await assertAdmin();
  const changed = await db
    .update(schema.registrations)
    .set({ paymentStatus: "verified", paymentVerifiedAt: new Date(), paymentNote: null })
    .where(and(eq(schema.registrations.id, registrationId), ne(schema.registrations.paymentStatus, "verified")))
    .returning({ id: schema.registrations.id });
  await paymentResultsChanged(changed.map((c) => c.id));
  notifyRegistrations(
    "payment_verified",
    changed.map((c) => c.id),
  );
  refresh();
}

export async function rejectPaymentAction(registrationId: string, note: string) {
  await assertAdmin();
  const changed = await db
    .update(schema.registrations)
    .set({
      paymentStatus: "rejected",
      paymentVerifiedAt: null,
      paymentNote: note.trim().slice(0, 200) || "We could not find this transaction. Please check the UTR and re-submit.",
      utr: null,
    })
    .where(and(eq(schema.registrations.id, registrationId), ne(schema.registrations.paymentStatus, "rejected")))
    .returning({ id: schema.registrations.id });
  await paymentResultsChanged(changed.map((c) => c.id));
  notifyRegistrations(
    "payment_rejected",
    changed.map((c) => c.id),
  );
  refresh();
}

/** Mark as paid without a UTR — e.g. cash collected at a school. */
export async function markPaidManuallyAction(registrationId: string) {
  await assertAdmin();
  const changed = await db
    .update(schema.registrations)
    .set({ paymentStatus: "verified", paymentVerifiedAt: new Date(), paymentNote: "Marked paid by admin" })
    .where(and(eq(schema.registrations.id, registrationId), ne(schema.registrations.paymentStatus, "verified")))
    .returning({ id: schema.registrations.id });
  await paymentResultsChanged(changed.map((c) => c.id));
  notifyRegistrations(
    "payment_verified",
    changed.map((c) => c.id),
  );
  refresh();
}

export type BulkState = { rows?: Awaited<ReturnType<typeof reconcile>>; message?: string; raw?: string };

async function reconcile(lines: ReturnType<typeof parseStatement>, approved?: Map<number, { id: string; school: boolean }>) {
  const refs = lines.map(({ ref }) => ref);
  return db.transaction(async (tx) => {
    const owners = [];
    for (const table of [schema.schools, schema.registrations]) {
      const rows = await tx
        .select({ id: table.id, utr: table.utr, fee: table.feeAmount, status: table.paymentStatus })
        .from(table)
        .where(inArray(table.utr, refs));
      owners.push(...rows.map((r) => ({ ...r, school: table === schema.schools })));
    }
    const preview = [];
    for (const { number, ref, amount, issue: formatIssue } of lines) {
      const matches = owners.filter((o) => o.utr === ref);
      const owner = matches[0];
      let issue = formatIssue;
      if (!issue) {
        if (refs.indexOf(ref) !== refs.lastIndexOf(ref) || matches.length > 1) issue = "Duplicate reference";
        else if (!owner || owner.status !== "submitted") issue = "No pending match";
        else if (!owner.fee || Number(amount) !== owner.fee) issue = "Amount mismatch";
      }
      const prior = approved?.get(number);
      if (!issue && approved && (prior?.id !== owner.id || prior.school !== owner.school)) {
        issue = "Match changed. Preview again.";
      }
      if (!issue && approved) {
        const table = owner.school ? schema.schools : schema.registrations;
        const update = { paymentStatus: "verified" as const, paymentVerifiedAt: new Date(), paymentNote: null };
        const result = await tx
          .update(table)
          .set(update)
          .where(and(eq(table.id, owner.id), eq(table.utr, ref), eq(table.paymentStatus, "submitted"), eq(table.feeAmount, owner.fee)));
        if (!result.rowsAffected) throw Error("Pending payment changed. Preview again.");
        if (owner.school) await tx.update(schema.registrations).set(update).where(eq(schema.registrations.schoolId, owner.id));
      }
      preview.push({ number, ref, amount, issue, expected: owner?.fee, id: owner?.id, school: owner?.school });
    }
    return preview;
  });
}

export async function bulkVerifyAction(prev: BulkState, formData: FormData): Promise<BulkState> {
  await assertAdmin();
  const raw = String(formData.get("utrs") ?? "");
  const lines = parseStatement(raw);
  if (!lines.length || lines.length > 300) return { message: "Paste 1 to 300 rows." };
  const commit = formData.get("intent") === "commit" && prev.raw === raw;
  const approved = commit ? new Map(prev.rows?.filter((r) => !r.issue).map((r) => [r.number, r])) : undefined;
  const rows = await reconcile(lines, approved);
  if (!commit) return { raw, rows };
  const clean = rows.filter((r) => !r.issue);
  await paymentResultsChanged(clean.map((r) => r.id));
  notifyRegistrations(
    "payment_verified",
    clean.filter((r) => !r.school).map((r) => r.id),
  );
  for (const r of clean) if (r.school) notifySchool("school_payment_verified", r.id);
  refresh();
  return { message: `${clean.length} verified. Exceptions left unchanged.`, rows: rows.filter((r) => r.issue) };
}

export async function resetPinAction(registrationId: string) {
  await assertAdmin();
  const pin = randomDigits(6);
  const reg = await db.query.registrations.findFirst({ where: eq(schema.registrations.id, registrationId), columns: { schoolId: true } });
  await db
    .update(schema.registrations)
    .set({ pinHash: await hashSecret(pin), pinEnc: reg?.schoolId ? encryptPin(pin) : null, failedLogins: 0, lockedUntil: null })
    .where(eq(schema.registrations.id, registrationId));
  return { pin };
}

/** Changes a school's payment status, mirrors it onto its students and emails the school. */
async function setSchoolPayment(schoolId: string, status: "verified" | "rejected", note?: string) {
  const changed = await db
    .update(schema.schools)
    .set(
      status === "verified"
        ? { paymentStatus: "verified", paymentVerifiedAt: new Date(), paymentNote: note ?? null }
        : {
            paymentStatus: "rejected",
            paymentVerifiedAt: null,
            utr: null,
            paymentNote: note?.trim().slice(0, 200) || "We could not find this transaction. Please check the UTR and re-submit.",
          },
    )
    .where(and(eq(schema.schools.id, schoolId), ne(schema.schools.paymentStatus, status)))
    .returning({ id: schema.schools.id });
  if (!changed.length) return;
  await syncSchoolStudents(schoolId, status);
  await paymentResultsChanged([schoolId]);
  notifySchool(status === "verified" ? "school_payment_verified" : "school_payment_rejected", schoolId);
}

export async function verifySchoolPaymentAction(schoolId: string) {
  await assertAdmin();
  await setSchoolPayment(schoolId, "verified");
  refresh();
}

export async function rejectSchoolPaymentAction(schoolId: string, note: string) {
  await assertAdmin();
  await setSchoolPayment(schoolId, "rejected", note);
  refresh();
}

/** Mark a school as paid without a UTR, e.g. a bank transfer or cheque. */
export async function markSchoolPaidAction(schoolId: string) {
  await assertAdmin();
  await setSchoolPayment(schoolId, "verified", "Marked paid by admin");
  refresh();
}

/** Gives a school a new temporary password (shown once to the organiser). */
export async function resetSchoolPasswordAction(schoolId: string) {
  await assertAdmin();
  const password = `${randomCode(4)}-${randomCode(4)}`;
  await db
    .update(schema.schools)
    .set({ passwordHash: await hashSecret(password), failedLogins: 0, lockedUntil: null })
    .where(eq(schema.schools.id, schoolId));
  return { password };
}

export async function disqualifyAttemptAction(attemptId: string, reason: string) {
  await assertAdmin();
  await db
    .update(schema.attempts)
    .set({ status: "disqualified", adminNote: reason.trim().slice(0, 200) || "Disqualified for unfair means", rank: null, award: null })
    .where(eq(schema.attempts.id, attemptId));
  refresh();
}

export async function restoreAttemptAction(attemptId: string) {
  await assertAdmin();
  await db
    .update(schema.attempts)
    .set({ status: "submitted", adminNote: null, flagged: false })
    .where(and(eq(schema.attempts.id, attemptId), eq(schema.attempts.status, "disqualified")));
  refresh();
}

/** Allow a student to retake (e.g. a genuine technical failure). Deletes the attempt. */
export async function resetAttemptAction(attemptId: string) {
  await assertAdmin();
  await db.delete(schema.attempts).where(eq(schema.attempts.id, attemptId));
  refresh();
}

export async function computeResultsAction() {
  await assertAdmin();
  const r = await computeResults();
  refresh();
  return r;
}

export async function setResultsModeAction(mode: ResultsMode) {
  await assertAdmin();
  await setSetting("results_mode", mode);
  if (mode === "published") await computeResults();
  refresh();
}

export type EmailActionState = { ok?: boolean; message?: string };

export async function sendTestEmailAction(_prev: EmailActionState, formData: FormData): Promise<EmailActionState> {
  await assertAdmin();
  const to = String(formData.get("to") ?? "").trim();
  if (!EMAIL_RE.test(to)) return { message: "Enter a valid email address." };
  const ok = await deliver("test", testEmail(to));
  refresh();
  if (ok) return { ok: true, message: `Sent to ${to}. Check the inbox and the spam folder.` };
  return {
    message: emailSettings().enabled
      ? "Sending failed. The reason is in the log below."
      : "Email isn't switched on yet (RESEND_API_KEY is not set), so the test was only logged.",
  };
}

/** Emails every ranked student's parent their result and certificate link. Safe to click again: already-emailed families are skipped. */
export async function sendResultEmailsAction(): Promise<EmailActionState> {
  await assertAdmin();
  if (!(await resultsLive(Date.now()))) return { message: "Publish the results first, then send the emails." };
  const queue = await pendingResultEmails();
  if (!queue.length) return { ok: true, message: "Every ranked student with an email has already been sent their result." };
  sendResultEmails(queue);
  return { ok: true, message: `Sending ${queue.length} result emails in the background. Refresh this page in a minute to see progress.` };
}

export type InviteFormState = { ok?: boolean; message?: string; link?: string };

/** Creates a free registration link. Expiry is the end of the chosen day in IST. */
export async function createInviteAction(_prev: InviteFormState, formData: FormData): Promise<InviteFormState> {
  await assertAdmin();
  const label = String(formData.get("label") ?? "").trim();
  const maxUses = Number(formData.get("maxUses"));
  const expires = String(formData.get("expires") ?? "").trim();
  if (label.length < 2 || label.length > 80) return { message: "Give the link a name of 2 to 80 characters, e.g. the school or group it is for." };
  if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 1000) return { message: "Uses must be a whole number from 1 to 1000." };
  let expiresAt: Date | null = null;
  if (expires) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expires)) return { message: "Choose a valid expiry date." };
    expiresAt = new Date(Date.parse(`${expires}T23:59:59.999+05:30`));
    if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) return { message: "The expiry date must be today or later." };
  }
  for (let i = 0; i < 5; i++) {
    const code = randomCode(10);
    const taken = await db.query.invites.findFirst({ where: eq(schema.invites.code, code), columns: { id: true } });
    if (taken) continue;
    await db.insert(schema.invites).values({ id: crypto.randomUUID(), code, label, maxUses, expiresAt, createdAt: new Date() });
    refresh();
    return { ok: true, message: `Link created for ${label}.`, link: inviteLink(code) };
  }
  return { message: "Could not create a unique code. Please try again." };
}

export async function setInviteDisabledAction(id: string, disabled: boolean) {
  await assertAdmin();
  await db.update(schema.invites).set({ disabled }).where(eq(schema.invites.id, id));
  refresh();
}
