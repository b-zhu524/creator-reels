// Loads the feed page by page in the browser.
import type { FeedFilter, FeedResponse, NewItemsQuery, NewItemsResponse } from "./feed-query.ts";

/** The next page is requested once this many items or fewer follow the one on screen. */
const ITEMS_AHEAD = 5;

const TIMEOUT_MS = 15_000;

/** Whether it is time to load more. `index` is the item on screen, out of `count` loaded ones. */
export const isPageDue = (index: number, count: number): boolean =>
  count - 1 - index <= ITEMS_AHEAD;

/** A null `cursor` asks for the first page. */
export async function fetchPage(
  cursor: string | null,
  { creatorId, hideWatched }: FeedFilter,
): Promise<FeedResponse> {
  const params = new URLSearchParams();
  if (cursor !== null) params.set("cursor", cursor);
  if (creatorId !== null) params.set("creator", String(creatorId));
  if (hideWatched) params.set("hideWatched", "1");
  return requestFeed(`/api/feed?${params}`);
}

/** Asks for what was added to the feed since the browser loaded its part of it. */
export async function fetchNewItems(query: NewItemsQuery): Promise<NewItemsResponse> {
  return requestFeed("/api/feed", { method: "POST", body: JSON.stringify(query) });
}

async function requestFeed(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`The feed answered with status ${response.status}`);
  return response.json();
}
