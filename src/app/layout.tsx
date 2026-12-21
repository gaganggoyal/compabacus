import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { JsonLd } from "@/components/json-ld";
import { site } from "@/lib/config";
import "./globals.css";

const display = localFont({
  src: "../../node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2",
  variable: "--font-bricolage",
  weight: "200 800",
  display: "swap",
});

const sans = localFont({
  src: "../../node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2",
  variable: "--font-jakarta",
  weight: "200 800",
  display: "swap",
});

const description = "Join India’s online abacus championship for Nursery to Class 12. Explore class papers, free mock tests, December exam slots and verified certificates.";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name} · Online abacus competition, Nursery to Class 12`,
    template: `%s · ${site.shortName}`,
  },
  description,
  applicationName: site.shortName,
  keywords: [
    site.shortName,
    site.name,
    "abacus competition",
    "online abacus competition",
    "abacus competition 2026",
    "abacus olympiad",
    "abacus championship India",
    "mental maths competition",
    "maths competition for kids",
    "flash anzan",
    "abacus exam for kids",
    "abacus competition for schools",
  ],
  authors: [{ name: site.organiser, url: site.url }],
  creator: site.organiser,
  publisher: site.organiser,
  category: "education",
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: site.name,
    title: site.name,
    description: "Online abacus championship for Nursery to Class 12. Book a one-hour exam slot in December. Toppers win surprise gift vouchers; winners on New Year's Day.",
  },
  twitter: {
    card: "summary_large_image",
    title: site.name,
    description: "Online abacus championship for Nursery to Class 12. Exam slots across December. Toppers win surprise gift vouchers.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
  // Search Console / Bing Webmaster verification codes, if you verify with an HTML tag instead of DNS.
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  },
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  themeColor: "#15123b",
  width: "device-width",
  initialScale: 1,
};

const organizationLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${site.url}/#organization`,
  name: site.organiser,
  url: site.url,
  logo: `${site.url}/apple-icon`,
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

const websiteLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${site.url}/#website`,
  name: site.name,
  alternateName: site.shortName,
  url: site.url,
  inLanguage: "en-IN",
  publisher: { "@id": `${site.url}/#organization` },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${display.variable} ${sans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <JsonLd data={[organizationLd, websiteLd]} />
        {children}
      </body>
    </html>
  );
}
