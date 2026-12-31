// Loads the feed page by page in the browser.
import type { FeedFilter, FeedResponse } from "./feed-query.ts";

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
  const response = await fetch(`/api/feed?${params}`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`The feed answered with status ${response.status}`);
  return response.json();
}
