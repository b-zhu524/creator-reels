import { parseClipEvents, saveClipEvents } from "@/lib/clip-events";
import { getDb } from "@/lib/db";

/** Saves a batch of clip events. The body is a list like `[{"clipId": 1, "event": "watch", "valueSec": 9.5, "at": 1700000000000}]`. */
export async function POST(request: Request): Promise<Response> {
  const events = parseClipEvents(await request.json().catch(() => null));
  if (!events) return Response.json({ error: "The body must be a list of clip events" }, { status: 400 });
  saveClipEvents(getDb(), events);
  return new Response(null, { status: 204 });
}
