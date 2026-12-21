import { socialCard } from "@/lib/social-card";

export const alt = "Kudos Cup 2026 results and Hall of Fame";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function ResultsCard() {
  return socialCard("Results and Hall of Fame", "Abacus Championship 2026 · Nursery to Class 12");
}
