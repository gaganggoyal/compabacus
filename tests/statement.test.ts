import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseStatement } from "@/lib/bank-statement";

test("downloadable CSV has two valid examples", () => {
  const rows = parseStatement(readFileSync("public/bulk-verify.csv", "utf8"));
  assert.deepEqual(
    rows.map((r) => r.issue || r.amount),
    ["499.00", "9999.00"],
  );
});

test("bank amounts support Indian grouping and TSV, reject invalid grouping and multiple currencies", () => {
  for (const amount of ["₹1,23,456.00", "123,456.00 INR", "INR 123456.00"]) {
    assert.equal(
      parseStatement("123456789012\tCR\t" + amount)[0].amount,
      "123456.00",
    );
  }
  for (const amount of [
    "1,2,345",
    "1,000,00",
    "INR 499 ₹",
    "499e0",
    "+499",
    "₹499 INR",
    "499.00 DR",
  ]) {
    assert.ok(parseStatement('123456789012,CR,"' + amount + '"')[0].issue);
  }
});
