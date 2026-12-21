import { seo } from "@/lib/seo";
import { Suspense } from "react";
import Link from "next/link";
import { GRADES } from "@/lib/exam/papers";
import { classPath, resolveGrade } from "@/lib/practice";
import { PracticeClient } from "@/components/exam/practice-client";
import { Eyebrow } from "@/components/ui";

export const metadata = seo("/practice");

/** Lets links like /practice?class=C3 open with that class already selected. */
async function WithClass({ searchParams }: { searchParams: PageProps<"/practice">["searchParams"] }) {
  const { class: grade } = await searchParams;
  return <PracticeClient initialGrade={resolveGrade(grade)?.id} />;
}

export default function PracticePage({ searchParams }: PageProps<"/practice">) {
  return (
    <div className="container-x py-12 sm:py-16">
      <div className="max-w-2xl">
        <Eyebrow>Free mock tests</Eyebrow>
        <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">Practise exactly like the real exam</h1>
        <p className="mt-4 text-lg text-ink/60">
          Pick your child&apos;s class and get the same kind of paper as the championship: same question types, same timer, same Flash Round,
          four options for every question. A fresh paper every time, unlimited and free — no login needed.
        </p>
      </div>
      <nav className="mt-8" aria-label="Class mock tests">
        <h2 className="font-display text-xl font-bold">Explore your class syllabus and sample sums</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {GRADES.map((g) => (
            <Link
              key={g.id}
              prefetch={false}
              href={classPath(g)}
              className="rounded-full bg-indigo-50 px-4 py-3 text-sm font-bold text-indigo-800 hover:bg-indigo-100"
            >
              {g.label}
            </Link>
          ))}
        </div>
      </nav>
      <div className="mt-10">
        <Suspense fallback={<PracticeClient />}>
          <WithClass searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
