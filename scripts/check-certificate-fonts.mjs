// Run after next build. A standalone server copies only files listed in the route trace.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

for (const route of ["[certNo]", "sample"]) {
  const trace = `.next/server/app/certificate/${route}/route.js.nft.json`;
  const paths = new Set(JSON.parse(readFileSync(trace, "utf8")).files.map(file => resolve(dirname(trace), file)));
  for (const script of ["latin", "devanagari", "bengali", "gurmukhi", "gujarati", "oriya", "tamil", "telugu", "kannada", "malayalam"]) {
    const family = script === "latin" ? "noto-sans" : "noto-sans-" + script;
    const path = resolve(`node_modules/@fontsource/${family}/files/${family}-${script}-400-normal.woff`);
    assert.ok(paths.has(path) && existsSync(path), `${trace} missing ${path}`);
  }
}
console.log("All certificate fonts present in both route traces.");
