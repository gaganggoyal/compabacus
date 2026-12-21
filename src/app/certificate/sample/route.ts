import { renderCertificate } from "@/lib/certificate";
import { connection } from "next/server";

export async function GET() {
  await connection();
  const pdf = await renderCertificate({
    studentName: "Aarav Singh",
    school: null,
    city: "Ludhiana",
    state: "Punjab",
    grade: "C3",
    certNo: "SAMPLE",
    award: "merit",
    score: 36,
    maxScore: 45,
    rank: null,
  });
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "inline",
      "Cache-Control": "public, max-age=86400",
      "X-Robots-Tag": "noindex",
    },
  });
}
