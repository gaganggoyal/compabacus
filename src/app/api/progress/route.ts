import { saveProgressAction } from "@/app/actions/exam";

export async function POST(request: Request) {
  if (request.headers.get("X-Exam") !== "1") return new Response(null, { status: 403 });
  const data = await request.json().catch(() => null);
  if (!Array.isArray(data) || data.length !== 5 || typeof data[0] !== "string") return new Response(null, { status: 400 });
  const [id, answers, losses, seq, played] = data;
  return Response.json(await saveProgressAction(id, answers, losses, seq, played));
}
