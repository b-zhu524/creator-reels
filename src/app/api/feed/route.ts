import { getDb } from "@/lib/db";
import { loadFeed, loadNewItems, parseFeedQuery, parseNewItemsQuery } from "@/lib/feed-query";

/** One page of the feed. Parameters, all optional: `cursor`, `creator` (an ID) and `hideWatched` (0 or 1). */
export function GET(request: Request): Response {
  const query = parseFeedQuery(new URL(request.url).searchParams);
  if ("error" in query) return Response.json(query, { status: 400 });
  return Response.json(loadFeed(getDb(), query));
}

/** What was added to the feed since the browser loaded its part of it. The body is a `NewItemsQuery`. */
export async function POST(request: Request): Promise<Response> {
  const query = parseNewItemsQuery(await request.json().catch(() => null));
  if ("error" in query) return Response.json(query, { status: 400 });
  return Response.json(loadNewItems(getDb(), query));
}
