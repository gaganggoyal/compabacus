import { notFound } from "next/navigation";
import { totalQuestions } from "@/lib/exam/papers";
import { classPath, resolveGrade } from "@/lib/practice";
import { socialCard } from "@/lib/social-card";

export const alt = "Free class abacus mock test on Kudos Cup";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function ClassCard({ params }: { params: Promise<{ classSlug: string }> }) {
  const slug = (await params).classSlug;
  const grade = resolveGrade(slug);
  if (!grade || classPath(grade) !== "/practice/" + slug) notFound();
  return socialCard(
    grade.label + " Abacus Mock Test",
    `Free practice · ${totalQuestions(grade.paper)} questions · ${grade.paper.durationSec / 60} minutes`,
  );
}
