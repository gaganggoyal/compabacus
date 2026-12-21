"use client";

import { useState } from "react";
import { btn } from "./ui";

export function Readiness() {
  const [result, setResult] = useState("");
  async function check() {
    setResult("Checking…");
    const messages: string[] = [];
    try {
      localStorage.setItem("kc-ready", "1");
      if (localStorage.getItem("kc-ready") !== "1") throw Error();
      localStorage.removeItem("kc-ready");
      messages.push("Device storage works.");
    } catch {
      messages.push("Enable site storage for answer recovery.");
    }
    try {
      const start = performance.now();
      const response = await fetch("/api/availability", { cache: "no-store", signal: AbortSignal.timeout(6000) });
      if (!response.ok || !(await response.json()).asOf) throw Error();
      const ms = Math.round(performance.now() - start);
      messages.push(`Server reached in ${ms} ms.` + (ms > 2000 ? " Connection is slow. Try a stronger network." : ""));
    } catch {
      messages.push("Server unreachable. Check your connection and try again.");
    }
    setResult(messages.join(" "));
  }
  return (
    <div className="rounded-3xl bg-white p-6 ring-1 ring-ink/10">
      <h2 className="font-display text-xl font-bold">Ready for exam day?</h2>
      <p className="my-3 text-sm">Charge your device, silence calls and close other tabs. Test this browser before starting.</p>
      <button type="button" disabled={result === "Checking…"} className={btn("outline", "sm")} onClick={check}>
        Check device and network
      </button>
      <p className="mt-2 text-sm" role="status">
        {result}
      </p>
    </div>
  );
}
