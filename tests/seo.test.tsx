import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { JsonLd } from "@/components/json-ld";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { GRADES } from "@/lib/exam/papers";
import { classPath } from "@/lib/practice";
import { ORIGIN, classSeo, faqSchema, publicPages, seo } from "@/lib/seo";

test("27 public canonicals have distinct evergreen metadata and stable sitemap dates", () => {
  const pages = (Object.keys(publicPages) as (keyof typeof publicPages)[]).map(seo).concat(GRADES.map(classSeo));
  const entries = sitemap();
  assert.equal(entries.length, 27);
  assert.equal(new Set(entries.map((e) => e.url)).size, 27);
  assert.equal(new Set(pages.map((m) => m.description)).size, 27);
  assert.equal(new Set(pages.map((m) => JSON.stringify(m.title))).size, 27);
  for (const [i, page] of pages.entries()) {
    const url = entries[i].url;
    assert.equal(page.alternates?.canonical, url);
    assert.ok(url.startsWith(ORIGIN + "/"));
    assert.equal(entries[i].lastModified, "2026-12-21");
    assert.ok(
      page.title && typeof page.title === "object" && "absolute" in page.title && page.title.absolute && page.title.absolute.length < 60,
    );
    assert.ok(page.description && page.description.length >= 140 && page.description.length <= 160);
    assert.doesNotMatch(JSON.stringify(page), /₹|launch offer/i);
    if (i < 12 && !url.endsWith("/results")) assert.deepEqual(page.openGraph?.images, [ORIGIN + "/opengraph-image"]);
  }
  for (const grade of GRADES) assert.ok(entries.some((e) => e.url === ORIGIN + classPath(grade)));
});

test("crawl policy exposes public pages and protects private paths", () => {
  const { rules } = robots();
  assert.ok(!Array.isArray(rules));
  assert.deepEqual(rules.userAgent, ["*", "Googlebot", "Bingbot", "OAI-SearchBot", "PerplexityBot", "ClaudeBot"]);
  for (const path of ["/api", "/admin", "/dashboard", "/exam/live", "/schools/dashboard"]) assert.ok(rules.disallow?.includes(path));
  assert.equal(rules.allow, "/");
});

test("JSON-LD preserves FAQ text without allowing HTML script breakout", () => {
  const data = faqSchema([{ q: "</script><script>alert(1)</script>", a: "< & >" }]);
  const html = renderToStaticMarkup(<JsonLd data={data} />);
  assert.equal(html.match(/<script/g)?.length, 1);
  assert.ok(html.includes("\\u003c"));
  assert.deepEqual(JSON.parse(html.slice(html.indexOf(">") + 1, html.lastIndexOf("<"))), data);
});
