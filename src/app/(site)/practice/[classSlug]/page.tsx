import Link from "next/link";
import { notFound } from "next/navigation";
import { PracticeClient } from "@/components/exam/practice-client";
import { JsonLd } from "@/components/json-ld";
import { Card, Eyebrow, btn } from "@/components/ui";
import { generatePaper } from "@/lib/exam/generator";
import { GRADES, describeSection, totalQuestions } from "@/lib/exam/papers";
import { classPath, classSlug, mockSlug, resolveGrade } from "@/lib/practice";
import { classSeo, ORIGIN } from "@/lib/seo";

type Props = { params: Promise<{ classSlug: string }> };

export function generateStaticParams() {
  return GRADES.map((g) => ({ classSlug: mockSlug(g) }));
}

async function getGrade({ params }: Props) {
  const slug = (await params).classSlug;
  const grade = resolveGrade(slug);
  if (!grade || classPath(grade) !== "/practice/" + slug) notFound();
  return grade;
}

export async function generateMetadata(props: Props) {
  return classSeo(await getGrade(props));
}

export default async function ClassPractice(props: Props) {
  const grade = await getGrade(props);
  const url = ORIGIN + classPath(grade);
  const title = grade.label + " abacus mock test";
  const samples = generatePaper(grade.id, grade.paper, 20261201).sections.map(({ title, questions }) => {
    const q = questions[0];
    const sum =
      "rows" in q ? q.rows.map((n, i) => (i && n >= 0 ? "+ " + n : String(n))).join(" ") : `${q.a} ${q.kind === "mul" ? "×" : "÷"} ${q.b}`;
    return { title, text: sum + " = ?", answer: String(q.answer) };
  });
  const crumbs = [
    { name: "Kudos Cup", item: ORIGIN + "/" },
    { name: "Free mock tests", item: ORIGIN + "/practice" },
    { name: title, item: url },
  ];
  return (
    <div className="container-x py-12 sm:py-16">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": ["Quiz", "LearningResource"],
              name: title,
              url,
              educationalLevel: grade.label,
              inLanguage: "en-IN",
              isAccessibleForFree: true,
              learningResourceType: "Practice test",
              about: "Abacus arithmetic",
              hasPart: samples.map(({ text, answer }) => ({ "@type": "Question", text, acceptedAnswer: { "@type": "Answer", text: answer } })),
            },
            { "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, ...c })) },
          ],
        }}
      />
      <Link href="/practice" className="font-semibold text-indigo-700">
        ← All free mock tests
      </Link>
      <h1 className="mt-5 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">{title}</h1>
      <p className="mt-4 max-w-2xl text-lg text-ink/70">
        Try a quick round or take the full paper of {totalQuestions(grade.paper)} questions in {grade.paper.durationSec / 60} minutes. No login
        required.
      </p>
      <div className="my-8 grid gap-5 md:grid-cols-2">
        <Card className="p-6">
          <Eyebrow>Championship eligibility</Eyebrow>
          <p className="mt-2">
            {grade.label} students aged {grade.ages[0]}–{grade.ages[1]} on 1 December 2026.
          </p>
          <h2 className="mt-5 font-display text-2xl font-bold">{grade.label} syllabus</h2>
          <ul className="mt-3 space-y-2">
            {grade.paper.sections.map((s) => (
              <li key={s.id}>
                <strong>{s.count} × </strong>
                {describeSection(s)}
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-6">
          <h2 className="font-display text-2xl font-bold">Sample sums</h2>
          <p className="my-2 text-sm text-ink/70">Tap a sum to reveal the answer.</p>
          {samples.map(({ title, text, answer }) => (
            <details key={title} className="border-t border-ink/10 py-3">
              <summary className="cursor-pointer font-semibold">
                <span className="text-sm text-indigo-700">{title}</span> · {text}
              </summary>
              <p className="mt-2 font-bold text-emerald-800">Answer · {answer}</p>
            </details>
          ))}
        </Card>
      </div>
      <PracticeClient initialGrade={grade.id} dedicated />
      <div className="mt-8 flex flex-wrap items-center gap-6">
        <Link href={`/register?class=${classSlug(grade)}`} className={btn("gold")}>
          Register for {grade.label}
        </Link>
        <Link href="/rules" className="font-bold underline">
          Read the exam rules
        </Link>
      </div>
    </div>
  );
}
