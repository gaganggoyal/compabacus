import "server-only";
import "regenerator-runtime/runtime";
import fontkit from "@pdf-lib/fontkit";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  degrees,
  PDFHexString,
  beginText,
  endText,
  setFontAndSize,
  setFillingColor,
  setTextMatrix,
  showText,
  PDFDocument,
  type PDFFont,
  type PDFPage,
  StandardFonts,
  rgb,
} from "pdf-lib";
import QRCode from "qrcode";
import { site, times } from "./config";
import type { Award } from "./db/schema";
import { gradeLabel } from "./exam/papers";
import { AWARD_META, fmtDate } from "./format";

const INK = rgb(21 / 255, 18 / 255, 59 / 255);
const INDIGO = rgb(79 / 255, 70 / 255, 229 / 255);
const GOLD = rgb(217 / 255, 119 / 255, 6 / 255);
const GOLD_LIGHT = rgb(252 / 255, 211 / 255, 77 / 255);
const CREAM = rgb(251 / 255, 248 / 255, 242 / 255);
const MUTED = rgb(0.38, 0.37, 0.48);

const scripts = ["devanagari", "bengali", "gurmukhi", "gujarati", "oriya", "tamil", "telugu", "kannada", "malayalam"];
function scriptOf(ch: string) {
  const point = ch.codePointAt(0)!;
  return scripts[Math.floor((point - 0x900) / 128)] ?? "latin";
}

async function drawPersonalText(pdf: PDFDocument, page: PDFPage, text: string, y: number, size: number, color: typeof INK) {
  const runs: { script: string; text: string }[] = [];
  for (const ch of text.normalize("NFC").replace(/\s+/gu, " ").trim()) {
    const last = runs.at(-1);
    const script = /[\u200c\u200d]/u.test(ch) && last ? last.script : scriptOf(ch);
    if (last?.script === script) last.text += ch;
    else runs.push({ script, text: ch });
  }
  const fonts = new Map<string, Awaited<ReturnType<typeof load>>>();
  async function load(script: string) {
    const family = script === "latin" ? "noto-sans" : "noto-sans-" + script;
    const data = await readFile(join(process.cwd(), "node_modules/@fontsource", family, "files", family + "-" + script + "-400-normal.woff"));
    const font = await pdf.embedFont(data, { subset: true });
    return { font, face: fontkit.create(data), key: page.node.newFontDictionary(font.name, font.ref) };
  }
  const shaped = [];
  let width = 0;
  for (const run of runs) {
    const f = fonts.get(run.script) ?? (await load(run.script));
    fonts.set(run.script, f);
    const { positions } = f.face.layout(run.text);
    const codes = f.font.encodeText(run.text).asString();
    const unit = f.face.unitsPerEm;
    width += positions.reduce((total, p) => total + p.xAdvance, 0) / unit;
    shaped.push({ ...f, codes, positions, unit });
  }
  size = Math.min(size, (page.getWidth() - 160) / width);
  let x = (page.getWidth() - width * size) / 2;
  page.pushOperators(beginText(), setFillingColor(color));
  for (const { key, codes, positions, unit } of shaped) {
    page.pushOperators(setFontAndSize(key, size));
    // pdf-lib normally drops GPOS offsets. Position the subset glyphs individually for vowel signs and marks.
    positions.forEach((p, i) => {
      page.pushOperators(
        setTextMatrix(1, 0, 0, 1, x + (p.xOffset * size) / unit, y + (p.yOffset * size) / unit),
        showText(PDFHexString.of(codes.slice(4 * i, 4 * i + 4))),
      );
      x += (p.xAdvance * size) / unit;
    });
  }
  page.pushOperators(endText());
}

function center(page: PDFPage, text: string, y: number, font: PDFFont, size: number, color = INK, spacing = 0) {
  const t = text;
  const w = font.widthOfTextAtSize(t, size) + spacing * Math.max(0, t.length - 1);
  const x = (page.getWidth() - w) / 2;
  if (!spacing) {
    page.drawText(t, { x, y, size, font, color });
    return;
  }
  let cx = x;
  for (const ch of t) {
    page.drawText(ch, { x: cx, y, size, font, color });
    cx += font.widthOfTextAtSize(ch, size) + spacing;
  }
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(test, size) > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export type CertData = {
  certNo: string;
  award: Award;
  rank: number | null;
  score: number | null;
  maxScore: number | null;
  grade: string;
  studentName: string;
  school: string | null;
  city: string;
  state: string;
};

export async function renderCertificate(c: CertData) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`Certificate ${c.certNo}`);
  pdf.setAuthor(site.organiser);
  const page = pdf.addPage([842, 595]);
  const W = page.getWidth();
  const H = page.getHeight();

  const serif = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const serifItalic = await pdf.embedFont(StandardFonts.TimesRomanBoldItalic);
  const italic = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  // Background & frames
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: CREAM });
  page.drawRectangle({ x: 16, y: 16, width: W - 32, height: H - 32, borderColor: INK, borderWidth: 6 });
  page.drawRectangle({ x: 30, y: 30, width: W - 60, height: H - 60, borderColor: GOLD, borderWidth: 1.2 });

  // Corner beads
  const beads = [GOLD_LIGHT, INDIGO, rgb(244 / 255, 63 / 255, 94 / 255)];
  for (const [cx, cy] of [
    [52, H - 52],
    [W - 52, H - 52],
  ]) {
    beads.forEach((col, i) => page.drawEllipse({ x: cx + (cx < W / 2 ? i * 14 : -i * 14), y: cy, xScale: 6.5, yScale: 5, color: col }));
  }

  const meta = AWARD_META[c.award];
  const podium = c.award === "champion" || c.award === "runner_up_1" || c.award === "runner_up_2";

  center(page, site.organiser.toUpperCase(), H - 78, sansBold, 10, MUTED, 2.2);
  center(page, "CERTIFICATE", H - 132, serif, 46, INK, 6);
  center(page, c.award === "participation" ? "OF PARTICIPATION" : "OF ACHIEVEMENT", H - 158, sansBold, 13, GOLD, 4);

  center(page, "This certificate is proudly presented to", H - 202, italic, 15, MUTED);

  await drawPersonalText(pdf, page, c.studentName, H - 252, 36, INDIGO);
  page.drawLine({ start: { x: W / 2 - 190, y: H - 266 }, end: { x: W / 2 + 190, y: H - 266 }, thickness: 0.8, color: GOLD });

  const from = [c.school, `${c.city}, ${c.state}`].filter(Boolean).join(" · ");
  await drawPersonalText(pdf, page, from, H - 286, 11, MUTED);

  const achievement =
    c.award === "participation" ? `for participating in the ${site.name}` : `for being awarded ${meta.label.toUpperCase()} in the ${site.name}`;
  const body = `${achievement}, ${gradeLabel(c.grade)} category, held online from 1 to 31 December 2026.`;
  wrap(body, sans, 13, 560).forEach((line, i) => center(page, line, H - 322 - i * 19, sans, 13, INK));

  if (c.score != null && c.maxScore) {
    const stat = `Score ${c.score} / ${c.maxScore}${c.rank ? `   ·   Rank ${c.rank} in category` : ""}`;
    center(page, stat, H - 380, sansBold, 12, INK);
  }
  const dateText = fmtDate(times.resultsAt, { day: "numeric", month: "long", year: "numeric" });
  center(page, `Result declared on ${dateText}`, H - 400, sans, 10, MUTED);

  // Medal
  const mx = W / 2;
  const my = 108;
  if (podium) {
    const ribbon = c.award === "champion" ? GOLD : c.award === "runner_up_1" ? rgb(0.55, 0.58, 0.66) : rgb(0.7, 0.42, 0.2);
    page.drawRectangle({ x: mx - 22, y: my - 46, width: 14, height: 34, color: INDIGO });
    page.drawRectangle({ x: mx + 8, y: my - 46, width: 14, height: 34, color: INDIGO });
    page.drawCircle({ x: mx, y: my, size: 34, color: ribbon });
    page.drawCircle({ x: mx, y: my, size: 27, borderColor: CREAM, borderWidth: 1.4 });
    const label = c.award === "champion" ? "1st" : c.award === "runner_up_1" ? "2nd" : "3rd";
    const lw = serif.widthOfTextAtSize(label, 20);
    page.drawText(label, { x: mx - lw / 2, y: my - 7, size: 20, font: serif, color: CREAM });
  } else {
    page.drawCircle({ x: mx, y: my, size: 30, borderColor: GOLD, borderWidth: 2 });
    page.drawCircle({ x: mx, y: my, size: 24, color: c.award === "participation" ? INDIGO : GOLD });
    const label = c.award === "participation" ? "*" : c.award === "distinction" ? "90%+" : "75%+";
    const size = label === "*" ? 26 : 11;
    const lw = sansBold.widthOfTextAtSize(label, size);
    page.drawText(label, { x: mx - lw / 2, y: my - (label === "*" ? 12 : 4), size, font: sansBold, color: CREAM });
  }

  // Signatories: the founders, left and right of the medal
  const [left, right] = site.founders;
  for (const [f, cx] of [
    [left, 200],
    [right, W - 210],
  ] as const) {
    if (!f) continue;
    page.drawLine({ start: { x: cx - 90, y: 96 }, end: { x: cx + 90, y: 96 }, thickness: 0.8, color: INK });
    const nameText = f.name;
    page.drawText(nameText, { x: cx - serifItalic.widthOfTextAtSize(nameText, 15) / 2, y: 104, size: 15, font: serifItalic, color: INK });
    const roleText = `${f.role}, ${site.organiser}`;
    page.drawText(roleText, { x: cx - sans.widthOfTextAtSize(roleText, 9) / 2, y: 82, size: 9, font: sans, color: MUTED });
  }

  // Verification QR
  const verifyUrl = `${site.url}/verify?cert=${encodeURIComponent(c.certNo)}`;
  const qrPng = await QRCode.toBuffer(verifyUrl, { margin: 0, width: 220, color: { dark: "#15123b", light: "#fbf8f2" } });
  const qr = await pdf.embedPng(qrPng);
  page.drawImage(qr, { x: W - 112, y: 128, width: 58, height: 58 });
  page.drawText("Scan to verify", { x: W - 111, y: 118, size: 7, font: sans, color: MUTED });
  page.drawText(`Certificate No. ${c.certNo}`, { x: 54, y: 46, size: 8, font: sans, color: MUTED });
  const vtxt = `Verify at ${site.url.replace(/^https?:\/\//, "")}/verify`;
  page.drawText(vtxt, { x: W - 54 - sans.widthOfTextAtSize(vtxt, 8), y: 46, size: 8, font: sans, color: MUTED });

  if (c.certNo === "SAMPLE")
    page.drawText("SAMPLE", { font: sansBold, size: 130, color: INDIGO, rotate: degrees(23), opacity: 0.18, x: 145, y: 156 });
  return pdf.save();
}
