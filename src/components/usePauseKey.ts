"use client";

import { useEffect } from "react";
import { isPauseKey } from "@/lib/feed-steps";

/** Whether a tap or key press on this element is meant for a link, button or field. */
export const isOnControl = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest("a, button, input, select, textarea") !== null;

/** Calls `onPress` when Space is pressed, unless a control has the focus. `onPress` should stay the same function. */
export function usePauseKey(onPress: () => void) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isPauseKey(event)) return;
      const isControl = isOnControl(event.target);
      const isLink = event.target instanceof HTMLAnchorElement;
      // The browser would scroll the feed, even from a link. The other controls need the key themselves.
      if (!isControl || isLink) event.preventDefault();
      // Holding the key down is still one press.
      if (!isControl && !event.repeat) onPress();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onPress]);
}
