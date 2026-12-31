"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchNewItems, fetchPage, isPageDue } from "@/lib/feed-pages";
import { type FeedItem, itemKey } from "@/lib/feed-item";
import type { EmptyReason, FeedFilter, FeedResponse } from "@/lib/feed-query";

/** What comes after the last loaded item. An `EmptyReason` is "caught-up" with a known cause. */
export type FeedEndState = "loading" | "failed" | "caught-up" | EmptyReason;

/** `nextCursor` is undefined until the first page is there, and null after the last one. */
type Loaded = { items: FeedItem[]; nextCursor?: string | null; emptyReason?: EmptyReason };

/**
 * The items loaded so far. More follow as the item on screen, `index`, gets close to the last one.
 * Without a `firstPage`, that one is loaded too. `filter` should stay the same object.
 * When the user comes back to the page or to the screen after the last item, new items are added.
 */
export function useFeedPages(
  firstPage: FeedResponse | null,
  filter: FeedFilter,
  index: number,
  isPageVisible: boolean,
) {
  const [{ items, nextCursor, emptyReason }, setLoaded] = useState<Loaded>(firstPage ?? { items: [] });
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

  /** What the check for new items needs, without being a reason to check again. */
  const latest = useRef({ items, nextCursor, index });
  useEffect(() => {
    latest.current = { items, nextCursor, index };
  }, [items, nextCursor, index]);
  const isChecking = useRef(false);

  const checkForNew = useCallback(async () => {
    const { items, nextCursor: cursor } = latest.current;
    if (cursor === undefined || isChecking.current) return;
    isChecking.current = true;
    /** Right after the item on screen, or in place of the screen after the last one. */
    const insertAt = () => Math.min(latest.current.index + 1, latest.current.items.length);
    try {
      const known = items.map(itemKey);
      const added = await fetchNewItems({ ...filter, cursor, known, insertAt: insertAt() });
      const position = insertAt();
      setLoaded((loaded) => ({
        ...loaded,
        items: loaded.items.toSpliced(position, 0, ...added.items),
        emptyReason: added.emptyReason,
      }));
    } catch {
      // Nothing the user asked for is missing. The next return tries again.
    } finally {
      isChecking.current = false;
    }
  }, [filter]);

  // The first page can be old too: the browser's Back button shows the one from before.
  useEffect(() => {
    if (isPageVisible) void checkForNew();
  }, [isPageVisible, checkForNew]);

  const isCaughtUp = nextCursor === null && index === items.length;
  useEffect(() => {
    if (isCaughtUp) void checkForNew();
  }, [isCaughtUp, checkForNew]);

  const unfinished = hasFailed ? "failed" : "loading";
  const end: FeedEndState = nextCursor === null ? (emptyReason ?? "caught-up") : unfinished;
  return { items, end, loadMore };
}
