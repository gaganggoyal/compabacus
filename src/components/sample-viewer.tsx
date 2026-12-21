"use client";
import { useState } from "react";

export function SampleViewer() {
  const [open, setOpen] = useState(false);
  return (
    <details className="mt-6 rounded-3xl bg-white/10 p-5" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer text-lg font-bold text-amber-200">View a sample e-certificate</summary>
      {open && (
        <>
          <a className="my-4 block underline" href="/certificate/sample" target="_blank" rel="noopener">
            Open sample PDF in a new tab
          </a>
          <iframe className="w-full rounded-xl" title="Sample certificate" width="842" height="595" src="/certificate/sample#view=Fit" />
        </>
      )}
    </details>
  );
}
