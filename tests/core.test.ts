import { test } from "node:test";
import assert from "node:assert/strict";
import { generatePaper, scorePaper } from "@/lib/exam/generator";
import { GRADES, quickVersion } from "@/lib/exam/papers";
import { displayPrice, chargeFor } from "@/lib/pricing";
import { FINAL_CUTOFF, nextAvailable, ALL_SLOTS } from "@/lib/slots";

test("447,500 independent answers, options and scores", () => {
  let count = 0;
  for (const grade of GRADES)
    for (const spec of [grade.paper, quickVersion(grade.paper)])
      for (let seed = 1; seed <= 500; seed++) {
        const paper = generatePaper(grade.id, spec, seed);
        const answers: Record<string, string> = {};
        for (const section of paper.sections)
          for (const q of section.questions) {
            const answer = "rows" in q ? q.rows.reduce((a, b) => a + b, 0) : q.kind === "mul" ? q.a * q.b : q.a / q.b;
            assert.equal(q.answer, answer);
            assert.equal(new Set(q.options).size, 4);
            assert.ok(q.options.includes(answer));
            answers[q.id] = String(answer);
            count++;
          }
        const result = scorePaper(paper, answers);
        assert.equal(result.score, result.max);
        assert.equal(scorePaper(paper, {}).score, 0);
      }
  assert.equal(count, 447500);
});
test("26 Dec IST midnight through exclusive 1am cutover", () => {
  for (const [clock, individual, school] of [
    ["00:00:00", 10, 999],
    ["00:59:59.999", 10, 999],
    ["01:00:00", 499, 9999],
  ] as const) {
    const now = Date.parse("2026-12-26T" + clock + "+05:30");
    for (const fee of [displayPrice, chargeFor]) {
      assert.equal(fee("individual", now), individual);
      assert.equal(fee("school", now), school);
    }
  }
});
test("last slot stops at 19:50 IST or when sold out", () => {
  assert.equal(FINAL_CUTOFF, Date.parse("2026-12-31T19:50:00+05:30"));
  assert.ok(nextAvailable({}, FINAL_CUTOFF - 1));
  assert.equal(nextAvailable({}, FINAL_CUTOFF), undefined);
  assert.equal(nextAvailable({ [ALL_SLOTS.at(-1)!.start]: 100 }, FINAL_CUTOFF - 1), undefined);
});

import { DOB_MIN, DOB_MAX, eligibilityError, parseDob } from "@/lib/validation";
test("strict calendar and inclusive age bounds for both flows", () => {
  assert.equal(DOB_MIN, "2007-12-02");
  assert.equal(DOB_MAX, "2022-12-01");
  assert.equal(eligibilityError(DOB_MIN, "C12"), null);
  assert.equal(eligibilityError("2007-12-31", "C12"), null);
  assert.ok(eligibilityError("2007-12-01", "C12"));
  assert.ok(eligibilityError("2020-02-31", "C1"));
  assert.equal(parseDob("31/02/2020"), null);
  assert.equal(parseDob("29/02/2020"), "2020-02-29");
});

import { classSlug, resolveGrade } from "@/lib/practice";
test("all 15 challenge and mock classes round trip to editable registration", () => {
  assert.equal(GRADES.length, 15);
  for (const grade of GRADES) {
    assert.equal(resolveGrade(classSlug(grade)), grade);
    assert.equal(resolveGrade(grade.id), grade);
    const q = generatePaper(grade.id, grade.paper, 2026).sections[0].questions[0];
    assert.equal(q.kind, "addsub");
    assert.equal(q.options.length, 4);
  }
  assert.equal(resolveGrade("class-13"), undefined);
});
