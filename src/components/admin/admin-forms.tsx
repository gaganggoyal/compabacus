"use client";

import { Ban, Check, KeyRound, Mail, RotateCcw, Send, Undo2, X } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import {
  type BulkState,
  type EmailActionState,
  adminLoginAction,
  bulkVerifyAction,
  computeResultsAction,
  disqualifyAttemptAction,
  markPaidManuallyAction,
  markSchoolPaidAction,
  rejectPaymentAction,
  rejectSchoolPaymentAction,
  resetAttemptAction,
  resetPinAction,
  resetSchoolPasswordAction,
  restoreAttemptAction,
  sendResultEmailsAction,
  sendTestEmailAction,
  setResultsModeAction,
  verifyPaymentAction,
  verifySchoolPaymentAction,
} from "@/app/actions/admin";
import { btn, cn, inputCls } from "@/components/ui";
import type { ResultsMode } from "@/lib/settings";

export function AdminLoginForm() {
  const [state, action, pending] = useActionState(adminLoginAction, {});
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="password" name="password" placeholder="Admin password" className={inputCls} autoComplete="current-password" required />
      {state.message && <p className="text-sm font-medium text-rose-600">{state.message}</p>}
      <button type="submit" disabled={pending} className={cn(btn("primary"), "w-full")}>
        {pending ? "Checking…" : "Log in"}
      </button>
    </form>
  );
}

const small = "inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold transition disabled:opacity-50";

export function PaymentActions({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      {status === "submitted" && (
        <>
          <button
            type="button"
            disabled={pending}
            onClick={() => start(() => verifyPaymentAction(id))}
            className={cn(small, "bg-emerald-600 text-white hover:bg-emerald-500")}
          >
            <Check className="h-3.5 w-3.5" /> Verify
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              const note = window.prompt(
                "Reason shown to the parent (optional):",
                "We could not find this UPI reference in our account. Please check and re-submit.",
              );
              if (note !== null) start(() => rejectPaymentAction(id, note));
            }}
            className={cn(small, "bg-rose-50 text-rose-700 hover:bg-rose-100")}
          >
            <X className="h-3.5 w-3.5" /> Reject
          </button>
        </>
      )}
      {(status === "unpaid" || status === "rejected") && (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (window.confirm("Mark this registration as paid (e.g. cash received)?")) start(() => markPaidManuallyAction(id));
          }}
          className={cn(small, "bg-ink/5 text-ink hover:bg-ink/10")}
        >
          Mark paid
        </button>
      )}
    </div>
  );
}

export function SchoolPaymentActions({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      {status === "submitted" && (
        <>
          <button
            type="button"
            disabled={pending}
            onClick={() => start(() => verifySchoolPaymentAction(id))}
            className={cn(small, "bg-emerald-600 text-white hover:bg-emerald-500")}
          >
            <Check className="h-3.5 w-3.5" /> Verify
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              const note = window.prompt(
                "Reason shown to the school (optional):",
                "We could not find this UPI reference in our account. Please check and re-submit.",
              );
              if (note !== null) start(() => rejectSchoolPaymentAction(id, note));
            }}
            className={cn(small, "bg-rose-50 text-rose-700 hover:bg-rose-100")}
          >
            <X className="h-3.5 w-3.5" /> Reject
          </button>
        </>
      )}
      {(status === "unpaid" || status === "rejected") && (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (window.confirm("Mark this school as paid (e.g. bank transfer received)?")) start(() => markSchoolPaidAction(id));
          }}
          className={cn(small, "bg-ink/5 text-ink hover:bg-ink/10")}
        >
          Mark paid
        </button>
      )}
    </div>
  );
}

export function ResetSchoolPasswordButton({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  const [pw, setPw] = useState<string | null>(null);
  return pw ? (
    <span
      className="rounded-full bg-amber-100 px-3 py-1 font-mono text-xs font-bold text-amber-900"
      title="Share this with the school; they can keep using it"
    >
      New password {pw}
    </span>
  ) : (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(`Give ${name} a new password? The old one stops working.`)) return;
        start(async () => setPw((await resetSchoolPasswordAction(id)).password));
      }}
      className={cn(small, "bg-ink/5 text-ink hover:bg-ink/10")}
    >
      <KeyRound className="h-3.5 w-3.5" /> New password
    </button>
  );
}

export function ResetPinButton({ id, regNo }: { id: string; regNo: string }) {
  const [pending, start] = useTransition();
  const [pin, setPin] = useState<string | null>(null);
  return pin ? (
    <span className="rounded-full bg-amber-100 px-3 py-1 font-mono text-xs font-bold text-amber-900" title="Share this with the parent">
      New PIN {pin}
    </span>
  ) : (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(`Reset the PIN for ${regNo}?`)) return;
        start(async () => {
          const r = await resetPinAction(id);
          setPin(r.pin);
        });
      }}
      className={cn(small, "bg-ink/5 text-ink hover:bg-ink/10")}
    >
      <KeyRound className="h-3.5 w-3.5" /> Reset PIN
    </button>
  );
}

export function BulkVerifyForm() {
  const [state, action, pending] = useActionState<BulkState, FormData>(bulkVerifyAction, {});
  const [raw, setRaw] = useState("");
  const rows = state.raw && state.raw !== raw ? [] : (state.rows ?? []);
  return (
    <form action={action} className="space-y-3">
      <a className="inline-block text-sm font-semibold underline" href="/bulk-verify.csv" download>
        Download sample CSV (2 rows)
      </a>
      <textarea
        name="utrs"
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        rows={6}
        className={cn(inputCls, "font-mono")}
        placeholder="434512345678,CREDIT,499.00"
      />
      <button disabled={pending} className={btn("outline", "sm")}>
        Preview statement
      </button>
      {state.message && <p role="status">{state.message}</p>}
      {[false, true].map((exception) => {
        const group = rows.filter((r) => !!r.issue === exception);
        return (
          group.length > 0 && (
            <div className="overflow-auto" key={String(exception)}>
              <table className="w-full text-left text-sm">
                <caption>{exception ? "Exceptions · manual review" : "Clean matches"}</caption>
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>UTR</th>
                    <th>Amount</th>
                    <th>Expected</th>
                    <th>Review</th>
                  </tr>
                </thead>
                <tbody>
                  {group.map((r, i) => (
                    <tr key={i}>
                      <td>{r.number}</td>
                      <td>{r.ref}</td>
                      <td>{r.amount}</td>
                      <td>{r.expected}</td>
                      <td>{r.issue || (r.school ? "School" : "Student")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        );
      })}
      {rows.some((r) => !r.issue) && (
        <button disabled={pending} name="intent" value="commit" className={btn("primary", "sm")}>
          Verify clean matches
        </button>
      )}
    </form>
  );
}

export function AttemptActions({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      {status === "submitted" && (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            const reason = window.prompt("Disqualification reason (shown to the parent):", "Unfair means detected during review");
            if (reason !== null) start(() => disqualifyAttemptAction(id, reason));
          }}
          className={cn(small, "bg-rose-50 text-rose-700 hover:bg-rose-100")}
        >
          <Ban className="h-3.5 w-3.5" /> Disqualify
        </button>
      )}
      {status === "disqualified" && (
        <button
          type="button"
          disabled={pending}
          onClick={() => start(() => restoreAttemptAction(id))}
          className={cn(small, "bg-ink/5 hover:bg-ink/10")}
        >
          <Undo2 className="h-3.5 w-3.5" /> Restore
        </button>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (window.confirm("Delete this attempt and allow a fresh exam? This cannot be undone.")) start(() => resetAttemptAction(id));
        }}
        className={cn(small, "bg-ink/5 hover:bg-ink/10")}
      >
        <RotateCcw className="h-3.5 w-3.5" /> Allow retake
      </button>
    </div>
  );
}

export function TestEmailForm() {
  const [state, action, pending] = useActionState<EmailActionState, FormData>(sendTestEmailAction, {});
  return (
    <form action={action} className="mt-3 space-y-2">
      <div className="flex gap-2">
        <input name="to" type="email" placeholder="your@email.com" className={inputCls} required />
        <button type="submit" disabled={pending} className={btn("dark")}>
          <Mail className="h-4 w-4" /> {pending ? "Sending…" : "Send"}
        </button>
      </div>
      {state.message && <p className={cn("text-sm", state.ok ? "text-emerald-700" : "text-rose-700")}>{state.message}</p>}
    </form>
  );
}

export function SendResultEmailsButton({ disabled, reason }: { disabled: boolean; reason?: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<EmailActionState | null>(null);
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={disabled || pending}
        onClick={() => {
          if (!window.confirm("Email every ranked family their result and certificate link now?")) return;
          start(async () => setMsg(await sendResultEmailsAction()));
        }}
        className={btn("primary", "sm")}
      >
        <Send className="h-4 w-4" /> {pending ? "Starting…" : "Email results to families"}
      </button>
      {reason && !msg && <p className="text-xs text-ink/50">{reason}</p>}
      {msg?.message && <p className={cn("text-sm", msg.ok ? "text-emerald-700" : "text-rose-700")}>{msg.message}</p>}
    </div>
  );
}

export function ResultsControls({ mode }: { mode: ResultsMode }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(
          [
            { m: "auto", l: "Auto — reveal at the scheduled time" },
            { m: "published", l: "Publish now" },
            { m: "hidden", l: "Hide results" },
          ] as const
        ).map((o) => (
          <button
            key={o.m}
            type="button"
            disabled={pending}
            onClick={() => {
              if (o.m === "published" && !window.confirm("Publish results to everyone right now?")) return;
              start(() => setResultsModeAction(o.m));
            }}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-semibold ring-1 transition",
              mode === o.m ? "bg-ink text-white ring-ink" : "bg-white text-ink/70 ring-ink/15 hover:ring-ink/30",
            )}
          >
            {o.l}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await computeResultsAction();
              setMsg(`Ranked ${r.ranked} students across ${r.categories} categories.`);
            })
          }
          className={btn("primary", "sm")}
        >
          {pending ? "Working…" : "Compute / refresh rankings"}
        </button>
        {msg && <span className="text-sm text-emerald-700">{msg}</span>}
      </div>
    </div>
  );
}
