import { requestNow } from "@/lib/now";
import { bookedCounts } from "@/lib/slots-server";

export async function GET() {
  const asOf = await requestNow();
  return Response.json({ asOf, counts: await bookedCounts() }, { headers: { "Cache-Control": "no-store" } });
}
