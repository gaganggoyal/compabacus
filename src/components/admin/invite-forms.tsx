"use client";

import { Link2, Power } from "lucide-react";
import { useActionState, useTransition } from "react";
import { type InviteFormState, createInviteAction, setInviteDisabledAction } from "@/app/actions/admin";
import { CopyButton } from "@/components/copy-button";
import { btn, cn, inputCls } from "@/components/ui";

export function CreateInviteForm() {
  const [state, action, pending] = useActionState<InviteFormState, FormData>(createInviteAction, {});
  return (
    <form action={action} className="space-y-4 rounded-2xl bg-white p-5 ring-1 ring-ink/8">
      <p className="font-display text-lg font-bold">New free registration link</p>
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem_11rem]">
        <label className="block text-sm font-semibold">
          For
          <input name="label" required maxLength={80} placeholder="e.g. Sunrise Academy parents" className={cn(inputCls, "mt-1")} />
        </label>
        <label className="block text-sm font-semibold">
          Uses
          <input name="maxUses" type="number" required min={1} max={1000} defaultValue={1} className={cn(inputCls, "mt-1")} />
        </label>
        <label className="block text-sm font-semibold">
          Expires (optional)
          <input name="expires" type="date" className={cn(inputCls, "mt-1")} />
        </label>
      </div>
      <p className="text-xs text-ink/55">
        Each use registers one child for free (fee ₹0, payment verified). Use 1 for a personal link, or more for a group. Anyone with the link can use it until
        the uses run out, so share it only with the people it is for.
      </p>
      <button type="submit" disabled={pending} className={btn("primary")}>
        <Link2 className="h-4 w-4" /> {pending ? "Creating…" : "Create link"}
      </button>
      {state.message && (
        <p role="status" className={cn("text-sm font-semibold", state.ok ? "text-emerald-700" : "text-rose-700")}>
          {state.message}
        </p>
      )}
      {state.link && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-emerald-50 px-4 py-3 ring-1 ring-emerald-200">
          <code className="break-all text-sm">{state.link}</code>
          <CopyButton value={state.link} label="Copy link" />
        </div>
      )}
    </form>
  );
}

export function InviteToggle({ id, disabled }: { id: string; disabled: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => setInviteDisabledAction(id, !disabled))}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold",
        disabled ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100" : "bg-rose-50 text-rose-700 hover:bg-rose-100",
      )}
    >
      <Power className="h-3.5 w-3.5" /> {disabled ? "Switch on" : "Switch off"}
    </button>
  );
}
