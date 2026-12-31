import { getDb } from "@/lib/db";
import { markWatched, parseWatchedRef } from "@/lib/watched";

/** Marks one feed item as watched. The body is `{"clipId": 1}` for a clip and `{"videoId": "abc"}` for the rest. */
export async function POST(request: Request): Promise<Response> {
  const ref = parseWatchedRef(await request.json().catch(() => null));
  if (!ref) return Response.json({ error: "clipId or videoId is missing" }, { status: 400 });
  markWatched(getDb(), ref);
  return new Response(null, { status: 204 });
}
