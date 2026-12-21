import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
// Run against a local production server. All public URLs, including images, stay on loopback.
const base = "http://127.0.0.1:" + (process.env.PORT ?? "3000");
async function check(path) {
  const res = await fetch(base + path, { redirect: "error" });
  assert.equal(res.status, 200, path);
  return res;
}
(async () => {
  const times = [];
  for (let i = 0; i < 15; i++) {
    const t = performance.now();
    const r = await check("/");
    times.push(Math.round((performance.now() - t) * 10) / 10);
    await r.arrayBuffer();
  }
  console.log("TTFB ms", times);
  const sitemap = await (await check("/sitemap.xml")).text();
  const urls = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => new URL(m[1]));
  assert.equal(urls.length, 27);
  assert.equal(urls.filter((url) => url.pathname.startsWith("/practice/")).length, 15);
  const locations = new Set(urls.map((url) => url.href));
  assert.equal(locations.size, urls.length);
  const dates = Array.from(sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g), (m) => m[1]);
  assert.equal(dates.length, urls.length);
  for (const date of dates) {
    assert.equal(new Date(date).toISOString().slice(0, 10), date);
    assert.ok(Date.parse(date) <= Date.now(), date);
  }
  const titles = new Set();
  const descriptions = new Set();
  const images = new Set();
  for (const url of urls) {
    const path = url.pathname;
    const response = await check(path);
    const html = await response.text();
    const w = new JSDOM(html).window,
      d = w.document;
    const get = (s) => d.querySelector(s)?.content;
    const canonical = d.querySelector('link[rel="canonical"]')?.href;
    assert.equal(canonical, url.href, path);
    assert.equal(url.origin, "https://kudoscup.com");
    assert.ok(d.title.length < 60 && d.title.length > 0, d.title);
    const desc = get('meta[name="description"]');
    assert.ok(desc.length >= 140 && desc.length <= 160, desc);
    assert.doesNotMatch(d.title + desc, /₹10/);
    assert.doesNotMatch(html, /data-dgst=|Minified React error|hydration failed/i);
    titles.add(d.title);
    descriptions.add(desc);
    const image = get('meta[property="og:image"]');
    assert.equal(image, get('meta[name="twitter:image"]'));
    assert.ok(image.startsWith("https://kudoscup.com/"), image);
    images.add(image);
    const json = [...d.querySelectorAll('script[type="application/ld+json"]')].flatMap((s) => {
      assert.ok(!s.textContent.includes("<"), path);
      const data = JSON.parse(s.textContent);
      return data["@graph"] || data;
    });
    const types = json.flatMap((x) => x["@type"]);
    if (path === "/") {
      assert.deepEqual(types, ["Organization", "WebSite", "EducationEvent", "FAQPage"]);
      console.log(
        "Homepage",
        response.headers.get("x-nextjs-cache"),
        response.headers.get("cache-control"),
        Buffer.byteLength(html),
        "bytes",
        json[2].offers.map((o) => [o.eligibleRegion, o.price]),
      );
      assert.ok(response.headers.get("x-nextjs-prerender")?.split(", ").includes("1"));
      assert.match(response.headers.get("cache-control") ?? "", /s-maxage=300/);
      assert.deepEqual(
        json[2].offers.map((o) => o.eligibleRegion),
        ["IN", "IN"],
      );
      assert.equal(new Set([...d.querySelectorAll('a[href^="/practice/"]')].map((a) => a.href)).size, 15);
    }
    if (path.startsWith("/practice/")) {
      assert.deepEqual(types, ["Quiz", "LearningResource", "BreadcrumbList"]);
      assert.equal(d.querySelectorAll("h1").length, 1);
      assert.ok(json[0].hasPart.length >= 1);
    }
    if (["/schools", "/rules"].includes(path)) assert.ok(types.includes("FAQPage"));
    w.close();
  }
  assert.equal(titles.size, urls.length);
  assert.equal(descriptions.size, urls.length);
  console.log("Verified", urls.length, "pages");
  assert.equal(images.size, 17);
  for (const image of images) {
    const url = new URL(image);
    const r = await check(url.pathname + url.search);
    assert.match(r.headers.get("content-type"), /image\/png/);
    const img = Buffer.from(await r.arrayBuffer());
    assert.equal(img.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(img.subarray(-8).toString("hex"), "49454e44ae426082");
    assert.equal(img.readUInt32BE(16), 1200);
    assert.equal(img.readUInt32BE(20), 630);
  }
  console.log("Verified", images.size, "OG PNGs");
  const rules = (await (await check("/robots.txt")).text()).split(/\r?\n/);
  assert.ok(rules.includes("Sitemap: https://kudoscup.com/sitemap.xml"));
  for (const path of ["/admin", "/api", "/dashboard", "/schools/dashboard", "/exam", "/exam/live", "/certificate", "/reset-pin"]) {
    assert.ok(rules.includes("Disallow: " + path), path);
  }
  for (const path of ["/admin", "/admin/login", "/dashboard", "/schools/dashboard", "/exam", "/api/availability", "/certificate/sample"]) {
    const response = await fetch(base + path, { redirect: "manual" });
    assert.ok(response.status < 400, path);
    assert.match(response.headers.get("x-robots-tag") ?? "", /noindex/, path);
    await response.arrayBuffer();
  }
  const links = [...(await (await check("/llms.txt")).text()).matchAll(/\]\(([^)]+)\)/g)];
  assert.ok(links.length > 0);
  for (const [, link] of links) assert.ok(locations.has(link), link);
  const login = await (await check("/login")).text();
  assert.match(login, /name="robots" content="noindex/);
  const invalid = await fetch(base + "/practice/invalid", { redirect: "error" });
  assert.ok(invalid.status === 404 || (await invalid.text()).includes("noindex"));
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
