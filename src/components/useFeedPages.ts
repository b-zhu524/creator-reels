"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchPage, isPageDue } from "@/lib/feed-pages";
import type { FeedResponse } from "@/lib/feed-query";

/** What comes after the last loaded item. */
export type FeedEndState = "loading" | "failed" | "caught-up";

/** The items loaded so far. More follow as the item on screen, `index`, gets close to the last one. */
export function useFeedPages(firstPage: FeedResponse, index: number) {
  const [{ items, nextCursor }, setLoaded] = useState(firstPage);
  const [hasFailed, setHasFailed] = useState(false);
  const isLoading = useRef(false);

  const loadMore = useCallback(async () => {
    if (nextCursor === null || isLoading.current) return;
    isLoading.current = true;
    setHasFailed(false);
    try {
      const page = await fetchPage(nextCursor);
      setLoaded((loaded) => ({ ...page, items: [...loaded.items, ...page.items] }));
    } catch {
      setHasFailed(true);
    } finally {
      isLoading.current = false;
    }
  }, [nextCursor]);

  // Runs again for each item the user moves to, which also retries after a failure.
  useEffect(() => {
    if (isPageDue(index, items.length)) void loadMore();
  }, [index, items.length, loadMore]);

  const end: FeedEndState = nextCursor === null ? "caught-up" : hasFailed ? "failed" : "loading";
  return { items, end, loadMore };
}
