import type { MetadataRoute } from "next";
import { GRADES } from "@/lib/exam/papers";
import { classPath } from "@/lib/practice";
import { ORIGIN, publicPages } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  // All core pages received new editorial metadata and class pages launched in this revision.
  // Advance only the affected entries when publishing subsequent content updates.
  const paths = [...Object.keys(publicPages), ...GRADES.map(classPath)];
  return paths.map(path => ({
    url: ORIGIN + path,
    lastModified: "2026-12-21",
  }));
}
