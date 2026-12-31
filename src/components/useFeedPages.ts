"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchPage, isPageDue } from "@/lib/feed-pages";
import type { FeedItem } from "@/lib/feed-item";
import type { FeedFilter, FeedResponse } from "@/lib/feed-query";

/** What comes after the last loaded item. */
export type FeedEndState = "loading" | "failed" | "caught-up";

/** `nextCursor` is undefined until the first page is there, and null after the last one. */
type Loaded = { items: FeedItem[]; nextCursor?: string | null };

/**
 * The items loaded so far. More follow as the item on screen, `index`, gets close to the last one.
 * Without a `firstPage`, that one is loaded too. `filter` should stay the same object.
 */
export function useFeedPages(firstPage: FeedResponse | null, filter: FeedFilter, index: number) {
  const [{ items, nextCursor }, setLoaded] = useState<Loaded>(firstPage ?? { items: [] });
  const [hasFailed, setHasFailed] = useState(false);
  const isLoading = useRef(false);

  const loadMore = useCallback(async () => {
    if (nextCursor === null || isLoading.current) return;
    isLoading.current = true;
    setHasFailed(false);
    try {
      const page = await fetchPage(nextCursor ?? null, filter);
      setLoaded((loaded) => ({ ...page, items: [...loaded.items, ...page.items] }));
    } catch {
      setHasFailed(true);
    } finally {
      isLoading.current = false;
    }
  }, [nextCursor, filter]);

  // Runs again for each item the user moves to, which also retries after a failure.
  useEffect(() => {
    if (isPageDue(index, items.length)) void loadMore();
  }, [index, items.length, loadMore]);

  const end: FeedEndState = nextCursor === null ? "caught-up" : hasFailed ? "failed" : "loading";
  return { items, end, loadMore };
}
