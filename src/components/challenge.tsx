"use client";

import { useState } from "react";
import Link from "next/link";
import { btn, cn } from "./ui";

type Sum = { id: string; label: string; slug: string; path: string; rows: number[]; options: number[]; answer: number };
export function Challenge({ sums }: { sums: Sum[] }) {
  const [id, setId] = useState("C3");
  const [answer, choose] = useState<number>();
  const sum = sums.find((s) => s.id === id)!;
  const query = "?class=" + sum.slug;
  return (
    <section aria-label="Mini challenge" className="mx-auto max-w-md rounded-[2rem] bg-cream p-5 text-ink shadow-2xl ring-4 ring-white/15 sm:p-8">
      <div aria-hidden className="mb-6 flex items-center rounded-full bg-ink/20 h-1">
        {["bg-indigo-600", "bg-indigo-600", "bg-indigo-600", "ml-auto bg-amber-400", "bg-amber-400"].map((color, i) => (
          <span key={i} className={cn("mx-0.5 h-5 w-7 rounded-full border-b-4 border-black/15", color)} />
        ))}
      </div>
      <h2 className="font-display text-3xl font-extrabold">Try 1 Abacus Sum</h2>
      <label className="mt-4 flex items-center justify-between text-sm font-bold">
        Choose a class
        <select
          className="rounded-xl bg-white px-4 py-3 ring-1 ring-ink/15"
          value={id}
          onChange={(e) => {
            setId(e.target.value);
            choose(undefined);
          }}
        >
          {sums.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <p className="my-5 text-center font-display text-3xl font-bold tabular-nums">
        {sum.rows.map((n, i) => (n < 0 ? " − " : i ? " + " : "") + Math.abs(n)).join("")} = ?
      </p>
      <div className="grid grid-cols-2 gap-3">
        {sum.options.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={answer === n}
            onClick={() => choose(n)}
            className={cn(
              "rounded-2xl py-4 text-xl font-bold ring-1 ring-ink/10",
              answer === n ? (n === sum.answer ? "bg-emerald-700 text-white" : "bg-rose-700 text-white") : "bg-white hover:bg-indigo-50",
            )}
          >
            {n}
          </button>
        ))}
      </div>
      <p role="status" className="my-4 text-center text-sm font-semibold">
        {answer === undefined
          ? "Tap an answer to check your sum."
          : answer === sum.answer
            ? "Correct! Ready for a timed paper?"
            : "Try again. Add each row in order."}
      </p>
      <Link href={sum.path} className={cn(btn("primary"), "w-full")}>
        Free {sum.label} mock test
      </Link>
      <Link href={"/register" + query} className="mt-4 block text-center text-sm font-bold underline">
        Register for {sum.label}
      </Link>
    </section>
  );
}
