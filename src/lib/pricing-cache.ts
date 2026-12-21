import "server-only";
import { cacheLife } from "next/cache";
import { OFFER_END, displayPrice, offerLive } from "./pricing";

/**
 * Current prices for server-rendered pages. Cached briefly so pages can stay static,
 * yet switch to the regular price within minutes of the offer ending (no redeploy needed).
 */
export async function pricingSnapshot() {
  "use cache";
  const now = Date.now();
  const expire = now < OFFER_END ? Math.min(3600, Math.max(300, Math.floor((OFFER_END - now) / 1000))) : 3600;
  cacheLife({ stale: 30, revalidate: Math.min(300, expire - 1), expire });
  return {
    offerLive: offerLive(now),
    individual: displayPrice("individual", now),
    school: displayPrice("school", now),
  };
}
