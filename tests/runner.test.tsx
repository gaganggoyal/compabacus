import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { ExamRunner, type RunnerProps } from "@/components/exam/exam-runner";
import { generatePaper, toClientPaper } from "@/lib/exam/generator";
import { GRADES } from "@/lib/exam/papers";

test("reload before flush, three immediate exits, locked flash countdown and interruptions", async () => {
  const { window } = new JSDOM("<main></main>", { url: "https://example.org", pretendToBeVisual: true });
  const { document, localStorage, HTMLButtonElement } = window;
  Object.assign(globalThis, { window, document, localStorage, HTMLButtonElement, IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(document.querySelector("main")!);
  const paper = toClientPaper(generatePaper("C3", GRADES[5].paper, 2));
  const calls: Parameters<NonNullable<RunnerProps["onSave"]>>[] = [];
  const props: RunnerProps = {
    paper,
    storageKey: "a",
    title: "Exam",
    deadline: Date.now() + 60000,
    serverNow: Date.now(),
    trackFocus: true,
    onSubmit: () => {},
    onSave: async (...args) => {
      calls.push(args);
      return { ok: true, serverNow: Date.now() };
    },
  };
  const button = (s: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(s))!;
  const click = async (b: Element) =>
    act(async () => {
      (b as HTMLElement).click();
    });
  const hide = async (hidden: boolean) =>
    act(async () => {
      Object.defineProperty(document, "hidden", { value: hidden, configurable: true });
      Object.defineProperty(document, "visibilityState", { value: hidden ? "hidden" : "visible", configurable: true });
      document.dispatchEvent(new window.Event("visibilitychange"));
    });
  try {
    await act(async () => root.render(<ExamRunner {...props} />));
    await click(document.querySelector('[role="radio"]')!);
    assert.match(document.body.textContent!, /On this device/);
    assert.equal(calls.length, 0);
    await act(async () => root.render(null));
    await act(async () => root.render(<ExamRunner {...props} />));
    assert.equal(calls[0][0].A1, String(paper.sections[0].questions[0].options[0]));
    assert.match(document.body.textContent!, /Saved/);
    for (let n = 1; n <= 3; n++) {
      await hide(true);
      assert.equal(calls.at(-1)![1], n);
      await hide(false);
      await click(button("OK, continue"));
    }
    await click(button("Flash Round"));
    await click(button("Start flash"));
    assert.ok(button("Prev").disabled);
    assert.ok(button("Submit").disabled);
    await hide(true);
    await hide(false);
    await click(button("OK, continue"));
    assert.deepEqual(calls.at(-1)![3], []);
    await click(button("Start flash"));
    for (let i = 0; i < 3; i++)
      await act(async () => {
        await new Promise((r) => setTimeout(r, 680));
      });
    assert.deepEqual(calls.at(-1)![3], ["F1"]);
    assert.ok(button("Prev").disabled);
    await hide(true);
    await hide(false);
    assert.ok(!button("Prev").disabled);
    assert.ok(!button("Start flash"));
  } finally {
    await act(async () => root.unmount());
    window.close();
  }
});

import { SlotPicker } from "@/components/slots/slot-picker";
import { ALL_SLOTS } from "@/lib/slots";
test("date changes and sold-out updates clear the submitted slot", async () => {
  const { window } = new JSDOM("<main></main>", { url: "https://example.org", pretendToBeVisual: true });
  const { document } = window;
  Object.assign(globalThis, { window, document, IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(document.querySelector("main")!);
  const clock = Date.now;
  Date.now = () => ALL_SLOTS[0].start - 1000;
  const render = (counts: Record<string, number>) =>
    act(async () => root.render(<SlotPicker counts={counts} asOf={Date.now()} action={async () => ({})} />));
  const pick = () => act(async () => document.querySelector<HTMLButtonElement>("li button")!.click());
  const selected = () => document.querySelector<HTMLInputElement>('[name="slot"]')!.value;
  try {
    await render({});
    await pick();
    assert.ok(selected());
    await act(async () => document.querySelectorAll<HTMLButtonElement>("button[aria-label]")[1].click());
    assert.equal(selected(), "");
    await pick();
    assert.ok(selected());
    await render(Object.fromEntries(ALL_SLOTS.map((s) => [s.start, 100])));
    assert.equal(selected(), "");
  } finally {
    Date.now = clock;
    await act(async () => root.unmount());
    window.close();
  }
});
