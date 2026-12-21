"use client";

import { Check, ChevronLeft, ChevronRight, Flag, LayoutGrid, Play, Send, TriangleExclamationPoint, Wifi, Zap } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LogoMark } from "@/components/brand";
import { btn, cn } from "@/components/ui";
import type { Answers, ClientPaper, ClientQuestion } from "@/lib/exam/generator";
import { fmtClock } from "@/lib/format";

type SaveFn = (
  answers: Answers,
  focusLosses: number,
  seq: number,
  played: string[],
) => Promise<{ ok: boolean; serverNow: number; closed?: boolean; error?: string }>;

export type RunnerProps = {
  paper: ClientPaper;
  title: string;
  subtitle?: string;
  deadline: number;
  serverNow: number;
  initialSeq?: number;
  initialPlayed?: string[];
  initialAnswers?: Answers;
  initialFocusLosses?: number;
  storageKey: string;
  trackFocus?: boolean;
  onSave?: SaveFn;
  onSubmit: (answers: Answers, focusLosses: number, seq: number, times: Record<string, number>) => Promise<void> | void;
};

type Item = { sectionIndex: number; q: ClientQuestion; n: number };

const LETTERS = "ABCD";
/** Pause after tapping an option before moving on, so the child sees their choice. */
const ADVANCE_MS = 350;

export function ExamRunner(props: RunnerProps) {
  const { paper, deadline, onSave, onSubmit, trackFocus = false, storageKey } = props;

  const items = useMemo<Item[]>(() => paper.sections.flatMap((s, si) => s.questions.map((q, qi) => ({ sectionIndex: si, q, n: qi + 1 }))), [paper]);

  const [answers, setAnswers] = useState<Answers>(props.initialAnswers ?? {});
  const [idx, setIdx] = useState(0);
  const [warn, setWarn] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [saveState, setSaveState] = useState<"ready" | "local" | "saving" | "saved" | "offline" | "memory">("ready");
  const [locked, setLocked] = useState(false);
  const [flashPlayed, setFlashPlayed] = useState(new Set(props.initialPlayed));
  const [flashDone, setFlashDone] = useState(flashPlayed);
  const played = useRef(flashPlayed);
  const seq = useRef(props.initialSeq ?? 0);
  const lossesRef = useRef(props.initialFocusLosses ?? 0);
  const modal = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  function openConfirm(event: React.MouseEvent<HTMLButtonElement>) {
    trigger.current = event.currentTarget;
    setConfirm(true);
  }
  const visible = confirm || submitting;
  useEffect(() => {
    if (!visible) return;
    const dialog = modal.current!;
    dialog.showModal();
    return () => {
      dialog.close();
      trigger.current?.focus();
    };
  }, [visible]);

  // Difference between the server clock and this device's clock, measured on mount and on every save.
  const offset = useRef(0);
  useEffect(() => {
    offset.current = props.serverNow - Date.now();
  }, [props.serverNow]);
  const [now, setNow] = useState(() => props.serverNow);
  const dirty = useRef(false);
  const submitted = useRef(false);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const answersRef = useRef(answers);
  const remaining = deadline - now;
  const current = items[idx];
  const section = paper.sections[current.sectionIndex];
  const answeredCount = items.filter((it) => (answers[it.q.id] ?? "") !== "").length;

  const times = useRef<Record<string, number>>({});
  const entered = useRef(0);
  const recordTime = useCallback(() => {
    const end = performance.now();
    times.current[section.id] = (times.current[section.id] ?? 0) + Math.max(0, end - entered.current);
    entered.current = end;
  }, [section.id]);
  useEffect(() => {
    entered.current = performance.now();
    return recordTime;
  }, [recordTime]);

  const doSubmit = useCallback(async () => {
    if (submitted.current) return;
    submitted.current = true;
    setSubmitting(true);
    setConfirm(false);
    try {
      recordTime();
      await onSubmit(answersRef.current, lossesRef.current, seq.current, { ...times.current });
    } catch {
      submitted.current = false;
      setSubmitting(false);
      setWarn("Could not submit — check your internet and press Submit again. Your answers are saved on this device.");
    }
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, [onSubmit, recordTime]);

  // Clock
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset.current), 250);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (remaining <= 0 && !submitted.current) void doSubmit();
  }, [remaining, doSubmit]);

  const backup = useCallback(() => {
    dirty.current = true;
    seq.current++;
    if (!onSave) return;
    try {
      localStorage.setItem(
        `answers:${storageKey}`,
        JSON.stringify({
          seq: seq.current,
          answers: answersRef.current,
          played: [...played.current],
          losses: lossesRef.current,
        }),
      );
      setSaveState("local");
    } catch {
      setSaveState("memory");
    }
  }, [onSave, storageKey]);

  const save = useCallback(async () => {
    if (!onSave || !dirty.current || submitted.current) return;
    const sent = seq.current;
    dirty.current = false;
    setSaveState("saving");
    try {
      const r = await onSave(answersRef.current, lossesRef.current, sent, [...played.current]);
      if (sent !== seq.current || submitted.current) return;
      offset.current = r.serverNow - Date.now();
      if (r.closed) {
        window.location.reload();
        return;
      }
      if (!r.ok) throw new Error();
      setSaveState("saved");
    } catch {
      if (sent !== seq.current) return;
      dirty.current = true;
      setSaveState("offline");
    }
  }, [onSave]);

  const restored = useRef(false);
  useEffect(() => {
    if (!onSave || restored.current || props.serverNow >= deadline) return;
    restored.current = true;
    try {
      const local = JSON.parse(localStorage.getItem(`answers:${storageKey}`) ?? "null");
      if (!Number.isSafeInteger(local?.seq) || local.seq <= seq.current || !Array.isArray(local.played)) return;
      seq.current = local.seq;
      lossesRef.current = Math.max(lossesRef.current, Number(local.losses) || 0);
      answersRef.current = { ...answersRef.current, ...local.answers };
      played.current = new Set([...played.current, ...local.played]);
      dirty.current = true;
      queueMicrotask(() => {
        setAnswers(answersRef.current);
        setFlashPlayed(played.current);
        setFlashDone(played.current);
        void save();
      });
    } catch {
      /* Storage can be unavailable in private browsing. */
    }
  }, [deadline, onSave, props.serverNow, save, storageKey]);

  // Autosave
  useEffect(() => {
    if (!onSave) return;
    const t = setInterval(save, 8000);
    return () => clearInterval(t);
  }, [onSave, save]);

  // Focus tracking
  useEffect(() => {
    if (!trackFocus) return;
    const onVis = () => {
      if (document.visibilityState === "hidden") {
        if (submitted.current) return;
        lossesRef.current++;
        backup();
        void save();
      } else if (!submitted.current) {
        setWarn("You left the exam screen. This is recorded — please stay on this page until you submit.");
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [trackFocus, save, backup]);

  // Warn before closing the tab
  useEffect(() => {
    const onBefore = (e: BeforeUnloadEvent) => {
      if (!submitted.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBefore);
    return () => window.removeEventListener("beforeunload", onBefore);
  }, []);

  useEffect(
    () => () => {
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
    },
    [],
  );

  const go = useCallback(
    (i: number) => {
      if (locked) return;
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
      setIdx(Math.max(0, Math.min(items.length - 1, i)));
      setPaletteOpen(false);
    },
    [items.length, locked],
  );

  const choose = useCallback(
    (qid: string, option: number) => {
      answersRef.current = { ...answersRef.current, [qid]: String(option) };
      setAnswers(answersRef.current);
      backup();
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
      const from = items.findIndex((it) => it.q.id === qid);
      if (from < items.length - 1) {
        advanceTimer.current = setTimeout(() => setIdx((i) => (i === from ? from + 1 : i)), ADVANCE_MS);
      }
    },
    [items, backup],
  );

  const markFlashPlayed = (id: string) => {
    played.current = new Set(played.current).add(id);
    setFlashPlayed(played.current);
    backup();
    void save();
  };

  const markFlashDone = useCallback((id: string) => setFlashDone((s) => new Set(s).add(id)), []);

  // Keyboard: 1–4 or A–D picks an option, arrows / Enter move between questions.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && e.target instanceof HTMLButtonElement) return;
      if (locked || confirm || submitting || warn || e.metaKey || e.ctrlKey || e.altKey) return;
      const q = items[idx].q;
      const key = e.key.toLowerCase();
      const pick = "1234".includes(key) ? Number(key) - 1 : "abcd".includes(key) && key.length === 1 ? "abcd".indexOf(key) : -1;
      if (pick >= 0) {
        if (q.kind === "flash" && !flashDone.has(q.id)) return;
        e.preventDefault();
        choose(q.id, q.options[pick]);
      } else if (e.key === "ArrowRight" || e.key === "Enter") {
        e.preventDefault();
        go(idx + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        go(idx - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items, idx, locked, confirm, submitting, warn, flashDone, choose, go]);

  const lowTime = remaining < 60_000;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-cream select-none">
      {/* Top bar */}
      <header className="border-b border-ink/10 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
          <LogoMark className="hidden h-8 w-8 sm:block" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-[15px] font-bold leading-tight">{props.title}</p>
            {props.subtitle && <p className="truncate text-xs text-ink/50">{props.subtitle}</p>}
          </div>
          {onSave && (
            <span role="status" className="flex items-center gap-1 text-xs font-medium text-ink/75">
              <Wifi className={cn("h-3.5 w-3.5", saveState === "offline" ? "text-rose-500" : "text-emerald-500")} />
              {saveState === "saving"
                ? "Saving…"
                : saveState === "offline"
                  ? "Retrying…"
                  : saveState === "saved"
                    ? "Saved"
                    : saveState === "local"
                      ? "On this device"
                      : saveState === "memory"
                        ? "Unsaved"
                        : "Ready"}
            </span>
          )}
          <div
            className={cn(
              "rounded-2xl px-3.5 py-1.5 font-display text-2xl font-bold tabular-nums ring-1",
              lowTime ? "animate-pulse bg-rose-50 text-rose-600 ring-rose-200" : "bg-ink text-white ring-ink",
            )}
            role="timer"
            aria-label="Time remaining"
          >
            {fmtClock(remaining)}
          </div>
          <button type="button" onClick={openConfirm} disabled={locked || submitting} className={btn("primary", "sm")}>
            <Send className="h-4 w-4" /> Submit
          </button>
        </div>
        {/* Section tabs */}
        <div className="mx-auto flex max-w-6xl gap-1.5 overflow-x-auto px-4 pb-3">
          {paper.sections.map((s, si) => {
            const first = items.findIndex((it) => it.sectionIndex === si);
            const done = s.questions.filter((q) => (answers[q.id] ?? "") !== "").length;
            const active = si === current.sectionIndex;
            return (
              <button
                key={s.id}
                type="button"
                disabled={locked}
                onClick={() => go(first)}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-semibold transition",
                  active ? "bg-indigo-600 text-white" : "bg-ink/5 text-ink/70 hover:bg-ink/10",
                )}
              >
                {s.kind === "flash" && <Zap className="h-3.5 w-3.5" />}
                {s.title}
                <span className={cn("rounded-full px-1.5 text-xs tabular-nums", active ? "bg-white/20" : "bg-white")}>
                  {done}/{s.questions.length}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Body */}
      <div className="flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-6">
          <div className="w-full max-w-md">
            <div className="mb-4 flex items-center justify-between text-sm font-semibold text-ink/50">
              <span>
                {section.title} · Q{current.n} of {section.questions.length}
              </span>
              <span className="tabular-nums">
                {idx + 1}/{items.length}
              </span>
            </div>
            <QuestionCard
              key={current.q.id + (flashDone.has(current.q.id) ? "-done" : "")}
              q={current.q}
              value={answers[current.q.id] ?? ""}
              onChoose={(o) => choose(current.q.id, o)}
              onLock={setLocked}
              flashPlayed={flashPlayed.has(current.q.id)}
              onFlashPlayed={() => markFlashPlayed(current.q.id)}
              onFlashDone={() => markFlashDone(current.q.id)}
            />
            <div className="mt-5 flex items-center justify-between gap-3">
              <button type="button" onClick={() => go(idx - 1)} disabled={locked || idx === 0} className={btn("outline")}>
                <ChevronLeft className="h-4 w-4" /> Prev
              </button>
              <button type="button" disabled={locked} onClick={() => setPaletteOpen((o) => !o)} className={cn(btn("ghost"), "lg:hidden")}>
                <LayoutGrid className="h-4 w-4" /> All
              </button>
              {idx < items.length - 1 ? (
                <button type="button" disabled={locked} onClick={() => go(idx + 1)} className={btn("dark")}>
                  {answers[current.q.id] ? "Next" : "Skip"} <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button type="button" onClick={openConfirm} disabled={locked} className={btn("primary")}>
                  <Flag className="h-4 w-4" /> Finish
                </button>
              )}
            </div>
            <p className="mt-4 text-center text-xs text-ink/40">
              Tap an answer to move on. You can come back and change it until you submit.
              <span className="hidden sm:inline"> Keys 1–4 also work.</span>
            </p>
          </div>
        </main>

        {/* Palette */}
        <aside
          className={cn(
            "w-72 shrink-0 overflow-y-auto border-l border-ink/10 bg-white p-4",
            paletteOpen ? "fixed inset-x-0 bottom-0 top-auto z-10 max-h-[60vh] w-auto rounded-t-3xl border-t shadow-2xl" : "hidden lg:block",
          )}
        >
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-bold">Questions</p>
            <p className="text-xs font-semibold text-ink/50">
              {answeredCount}/{items.length} answered
            </p>
          </div>
          {paper.sections.map((s) => (
            <div key={s.id} className="mb-4">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-ink/40">{s.title}</p>
              <div className="grid grid-cols-7 gap-1.5">
                {s.questions.map((q, qi) => {
                  const gi = items.findIndex((it) => it.q.id === q.id);
                  const answered = (answers[q.id] ?? "") !== "";
                  return (
                    <button
                      key={q.id}
                      type="button"
                      disabled={locked}
                      onClick={() => go(gi)}
                      className={cn(
                        "h-8 rounded-lg text-xs font-bold tabular-nums transition",
                        gi === idx ? "ring-2 ring-indigo-600 ring-offset-1" : "",
                        answered ? "bg-indigo-600 text-white" : "bg-ink/5 text-ink/60 hover:bg-ink/10",
                      )}
                      aria-label={`${s.title} question ${qi + 1}${answered ? ", answered" : ""}`}
                    >
                      {qi + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <button type="button" onClick={openConfirm} disabled={locked} className={cn(btn("primary"), "mt-2 w-full")}>
            <Send className="h-4 w-4" /> Submit paper
          </button>
        </aside>
      </div>

      {/* Warning toast */}
      {warn && (
        <div className="fixed inset-x-0 top-24 z-[60] mx-auto w-[min(92vw,30rem)] rounded-2xl bg-ink p-4 text-white shadow-2xl" role="alert">
          <div className="flex gap-3">
            <TriangleExclamationPoint className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <p className="text-sm">{warn}</p>
          </div>
          <button type="button" onClick={() => setWarn(null)} className={cn(btn("gold", "sm"), "mt-3 w-full")}>
            OK, continue
          </button>
        </div>
      )}

      {/* Confirm submit */}
      {(confirm || submitting) && (
        <dialog
          ref={modal}
          role="dialog"
          aria-label="Submit your paper"
          aria-modal="true"
          onCancel={(e) => {
            e.preventDefault();
            if (!submitting) setConfirm(false);
          }}
          className="m-auto w-full max-w-sm rounded-3xl backdrop:bg-ink/60"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
            {submitting ? (
              <>
                <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
                <p className="mt-4 font-display text-lg font-bold">Submitting your paper…</p>
              </>
            ) : (
              <>
                <p className="font-display text-xl font-bold">Submit your paper?</p>
                <p className="mt-2 text-ink/60">
                  You&apos;ve answered <b className="text-ink">{answeredCount}</b> of {items.length} questions.
                  {answeredCount < items.length && " Unanswered questions get zero."} You can&apos;t change answers after submitting.
                </p>
                <div className="mt-6 grid grid-cols-2 gap-3">
                  <button type="button" onClick={() => setConfirm(false)} className={btn("outline")}>
                    Keep working
                  </button>
                  <button type="button" onClick={doSubmit} className={btn("primary")}>
                    Submit
                  </button>
                </div>
              </>
            )}
          </div>
        </dialog>
      )}
    </div>
  );
}

function Num({ n }: { n: number }) {
  return n < 0 ? <span className="text-rose-600">−{Math.abs(n)}</span> : <span>{n}</span>;
}

function OptionGrid({ options, value, onChoose }: { options: number[]; value: string; onChoose: (o: number) => void }) {
  return (
    <div className="mt-6 grid grid-cols-2 gap-3" role="radiogroup" aria-label="Answer options">
      {options.map((o, i) => {
        const selected = value === String(o);
        const long = String(o).length >= 6;
        return (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={`Option ${LETTERS[i]}: ${o}`}
            onClick={() => onChoose(o)}
            className={cn(
              "relative rounded-2xl border-2 px-3 pb-3 pt-6 text-center transition active:scale-[0.97]",
              selected
                ? "border-indigo-600 bg-indigo-600 text-white shadow-lg shadow-indigo-600/30"
                : "border-ink/10 bg-white text-ink hover:border-indigo-300 hover:bg-indigo-50/60",
            )}
          >
            <span
              className={cn(
                "absolute left-2 top-2 grid h-5 min-w-5 place-items-center rounded-md px-1 text-[11px] font-bold",
                selected ? "bg-white/20 text-white" : "bg-ink/5 text-ink/50",
              )}
            >
              {LETTERS[i]}
            </span>
            {selected && <Check className="absolute right-2 top-2 h-4 w-4" />}
            <span className={cn("block font-display font-bold tabular-nums", long ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl")}>{o}</span>
          </button>
        );
      })}
    </div>
  );
}

function QuestionCard({
  q,
  value,
  onChoose,
  flashPlayed,
  onLock,
  onFlashPlayed,
  onFlashDone,
}: {
  q: ClientQuestion;
  value: string;
  onChoose: (o: number) => void;
  flashPlayed: boolean;
  onLock: (value: boolean) => void;
  onFlashPlayed: () => void;
  onFlashDone: () => void;
}) {
  if (q.kind === "flash") {
    return <FlashCard q={q} onLock={onLock} value={value} onChoose={onChoose} played={flashPlayed} onPlayed={onFlashPlayed} onDone={onFlashDone} />;
  }
  return (
    <div className="rounded-3xl bg-white p-5 shadow-[0_20px_60px_-30px_rgba(21,18,59,0.35)] ring-1 ring-ink/8 sm:p-8">
      {q.kind === "addsub" ? (
        <div className="mx-auto w-fit min-w-[8rem] text-right font-display text-4xl font-bold leading-[1.25] tabular-nums sm:text-5xl">
          {q.rows.map((r, i) => (
            <div key={i}>
              <Num n={r} />
            </div>
          ))}
          <div className="mt-2 border-t-[3px] border-ink" />
        </div>
      ) : (
        <div className="text-center font-display text-4xl font-bold tabular-nums sm:text-5xl">
          {q.a} <span className="text-indigo-600">{q.kind === "mul" ? "×" : "÷"}</span> {q.b} <span className="text-ink/30">=</span>
        </div>
      )}
      <OptionGrid options={q.options} value={value} onChoose={onChoose} />
    </div>
  );
}

function FlashCard({
  q,
  value,
  onChoose,
  played,
  onLock,
  onPlayed,
  onDone,
}: {
  q: Extract<ClientQuestion, { kind: "flash" }>;
  value: string;
  onChoose: (o: number) => void;
  played: boolean;
  onLock: (value: boolean) => void;
  onPlayed: () => void;
  onDone: () => void;
}) {
  const [stage, setStage] = useState<"idle" | "countdown" | "playing" | "done">(played ? "done" : "idle");
  const [step, setStep] = useState(0);
  const [count, setCount] = useState(3);
  // The parent re-renders 4×/s for the clock; keep the callback in a ref so the flash timer isn't reset each time.
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const started = useRef(played);
  useEffect(() => {
    if (stage === "playing" && !started.current && !document.hidden) {
      started.current = true;
      onPlayed();
    }
  }, [stage, onPlayed]);
  useEffect(() => {
    if (stage !== "countdown" && stage !== "playing") return;
    function interrupt() {
      if (!document.hidden) return;
      setStage(started.current ? "done" : "idle");
      if (started.current) onDoneRef.current();
      onLock(false);
    }
    document.addEventListener("visibilitychange", interrupt);
    if (document.hidden) queueMicrotask(interrupt);
    return () => document.removeEventListener("visibilitychange", interrupt);
  }, [stage, onLock]);
  useEffect(() => {
    if (stage === "countdown") {
      const t = setTimeout(() => {
        if (count <= 1) {
          setStep(0);
          setStage("playing");
        } else setCount((c) => c - 1);
      }, 650);
      return () => clearTimeout(t);
    }
    if (stage === "playing") {
      const t = setTimeout(() => {
        if (step + 1 >= q.rows.length) {
          setStage("done");
          onDoneRef.current();
          onLock(false);
        } else setStep((s) => s + 1);
      }, q.intervalMs);
      return () => clearTimeout(t);
    }
  }, [stage, step, count, q.rows.length, q.intervalMs, onLock]);

  return (
    <div className="overflow-hidden rounded-3xl bg-ink p-5 text-white shadow-2xl ring-1 ring-white/10 sm:p-8">
      <div className="grid min-h-[11rem] place-items-center">
        {stage === "idle" && (
          <div className="text-center">
            <Zap className="mx-auto h-8 w-8 text-amber-300" />
            <p className="mt-3 font-display text-xl font-bold">Flash round</p>
            <p className="mt-1 text-sm text-indigo-100/70">
              {q.rows.length} numbers will flash, one every {(q.intervalMs / 1000).toFixed(1)}s. Add them in your head, then pick the total.
              <br />
              <b className="text-amber-200">You can play it only once.</b>
            </p>
            <button
              type="button"
              onClick={() => {
                onLock(true);
                setCount(3);
                setStage("countdown");
              }}
              className={cn(btn("gold"), "mt-5")}
            >
              <Play className="h-4 w-4" /> Start flash
            </button>
          </div>
        )}
        {stage === "countdown" && <p className="font-display text-6xl font-extrabold text-amber-300">{count}</p>}
        {stage === "playing" && (
          <div className="text-center">
            <p key={step} className="animate-flash-in font-display text-8xl font-extrabold tabular-nums">
              {q.rows[step]}
            </p>
            <div className="mt-6 flex justify-center gap-1.5">
              {q.rows.map((_, i) => (
                <span key={i} className={cn("h-1.5 w-6 rounded-full", i <= step ? "bg-amber-300" : "bg-white/15")} />
              ))}
            </div>
          </div>
        )}
        {stage === "done" && (
          <div className="text-center">
            <p className="font-display text-2xl font-bold">What&apos;s the total?</p>
            <p className="mt-1 text-sm text-indigo-100/60">Flash used. An interruption after the first number ends playback.</p>
          </div>
        )}
      </div>
      {stage === "done" && <OptionGrid options={q.options} value={value} onChoose={onChoose} />}
    </div>
  );
}
