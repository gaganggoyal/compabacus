import type { Metadata } from "next";
import { site } from "./config";
import { type Grade, totalQuestions } from "./exam/papers";
import { classPath } from "./practice";

export const ORIGIN = `https://${site.domain}`;
export const metadataBase = new URL(ORIGIN);
export const publicPages = {
  "/": [
    "Kudos Cup 2026 | Online Abacus Championship",
    "Join India’s online abacus championship for Nursery to Class 12. Try a free mock test, explore your class syllabus and book a December 2026 exam slot.",
  ],
  "/register": [
    "Student Registration | Kudos Cup Abacus 2026",
    "Register your child for the Kudos Cup Abacus Championship. Check class eligibility and available exam slots, set a login PIN and pay the fee by UPI.",
  ],
  "/schools": [
    "Abacus Championship for Schools | Kudos Cup 2026",
    "Enter your school or academy in the Kudos Cup Abacus Championship. Import class lists, print student login slips and book online exam slots for December.",
  ],
  "/schools/register": [
    "Create a School Account | Kudos Cup 2026",
    "Register your school or academy for one fee covering all students. Create a Kudos Cup account to manage class lists, logins, exam slots and results.",
  ],
  "/practice": [
    "Free Abacus Mock Tests by Class | Kudos Cup",
    "Practise abacus sums online from Nursery to Class 12. Choose a quick or full timed mock test and review your score, speed and answers without signing in.",
  ],
  "/schedule": [
    "December 2026 Abacus Exam Schedule | Kudos Cup",
    "Explore the December 2026 Kudos Cup exam calendar. Check one-hour online exam slots, remaining seats and booking deadlines in Indian Standard Time.",
  ],
  "/rules": [
    "Abacus Exam Rules and Class Syllabus | Kudos Cup",
    "Check age eligibility, question counts and Flash Round speeds by class. Read the Kudos Cup rules for scoring, tie-breaks, exam conduct and certificates.",
  ],
  "/verify": [
    "Verify an Abacus Certificate | Kudos Cup",
    "Check the authenticity of a Kudos Cup Abacus Championship certificate. Enter its certificate number or scan the QR code on the PDF to confirm the award.",
  ],
  "/results": [
    "Abacus Results and Hall of Fame | Kudos Cup 2026",
    "Find the Kudos Cup Abacus Championship winners for Nursery to Class 12. See Champions and Runners-up by class after results go live on 1 January 2027.",
  ],
  "/privacy": [
    "Privacy Policy | Kudos Cup",
    "Learn how Kudos Cup handles student, parent and school information, what appears on certificates and in public results, and how to request corrections.",
  ],
  "/terms": [
    "Terms and Conditions | Kudos Cup",
    "Read the terms for entering the Kudos Cup Abacus Championship, including parental consent, account responsibilities, online exam conduct and awards.",
  ],
  "/refund-policy": [
    "Refund and Cancellation Policy | Kudos Cup",
    "Check the Kudos Cup refund policy before paying for the abacus championship. Learn how to report duplicate payments and request help with a transaction.",
  ],
} as const;

function pageMetadata(path: string, title: string, description: string): Metadata {
  const url = new URL(path, metadataBase).href;
  // Class and results routes supply their own file-based Open Graph images.
  const images = path === "/results" || path.startsWith("/practice/") ? {} : { images: [ORIGIN + "/opengraph-image"] };
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", siteName: site.shortName, locale: "en_IN", title, description, url, ...images },
    twitter: { card: "summary_large_image", title, description, ...images },
  };
}

export function seo(path: keyof typeof publicPages) {
  const [title, description] = publicPages[path];
  return pageMetadata(path, title, description);
}

export function classSeo(g: Grade) {
  return pageMetadata(
    classPath(g),
    `${g.label} Abacus Mock Test and Syllabus | Kudos Cup`,
    `Try a free ${g.label} abacus mock test with ${totalQuestions(g.paper)} questions in ${g.paper.durationSec / 60} minutes. Check the syllabus, age limits and sample sums, then review your score and speed.`,
  );
}

export function faqSchema(entries: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: entries.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
}

export const organizationLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${ORIGIN}/#organization`,
  name: site.organiser,
  url: ORIGIN,
  logo: `${ORIGIN}/apple-icon`,
  email: site.contact.email,
  founder: site.founders.map((f) => ({ "@type": "Person", name: f.name, jobTitle: f.role })),
  contactPoint: {
    "@type": "ContactPoint",
    telephone: `+${site.contact.whatsapp}`,
    email: site.contact.email,
    contactType: "customer support",
    areaServed: "IN",
    availableLanguage: ["en", "hi"],
  },
};

export const websiteLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${ORIGIN}/#website`,
  name: site.name,
  alternateName: site.shortName,
  url: ORIGIN,
  inLanguage: "en-IN",
  publisher: { "@id": `${ORIGIN}/#organization` },
};
