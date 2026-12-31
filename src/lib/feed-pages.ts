// Loads the feed page by page in the browser.
import type { FeedResponse } from "./feed-query.ts";

/** The next page is requested once this many items or fewer follow the one on screen. */
const ITEMS_AHEAD = 5;

const TIMEOUT_MS = 15_000;

/** Whether it is time to load more. `index` is the item on screen, out of `count` loaded ones. */
export const isPageDue = (index: number, count: number): boolean =>
  count - 1 - index <= ITEMS_AHEAD;

export async function fetchPage(cursor: string): Promise<FeedResponse> {
  const response = await fetch(`/api/feed?${new URLSearchParams({ cursor })}`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`The feed answered with status ${response.status}`);
  return response.json();
}
