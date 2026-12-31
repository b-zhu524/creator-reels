"use client";

import { type RefObject, useEffect } from "react";
import { hasArrived, keyStep, nextIndex, type Step, wheelStep } from "@/lib/feed-steps";

/** Only an embed that takes clicks counts, as the others are `inert`. On touch screens, a tap would count as well. */
const isMouseOverEmbed = (root: HTMLElement): boolean =>
  matchMedia("(hover: hover)").matches && root.querySelector("iframe:hover") !== null;

/**
 * Makes an arrow key press or a turn of the mouse wheel move the feed by exactly one item.
 * Swipes need nothing: CSS scroll-snap stops them at the next item.
 */
export function useFeedSteps(scroller: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    /** The item that a key or the wheel is moving the feed to. */
    let target: number | null = null;
    let lastWheelAt: number | null = null;
    /** Whether the feed moves because of a turn of the wheel over an embed. */
    let isEmbedTurn = false;

    const position = () => root.scrollTop / root.clientHeight;
    /** The last item the feed stood still on or passed. */
    let restingAt = Math.round(position());

    const move = (step: Step) => {
      if (step === 0) return;
      target = nextIndex({ position: position(), target, step, count: root.children.length });
      const isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      root.scrollTo({ top: target * root.clientHeight, behavior: isCalm ? "instant" : "smooth" });
      // At either end of the feed nothing moves, so no `scrollend` would follow.
      if (hasArrived(position(), target)) target = null;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const step = keyStep(event);
      if (step === 0) return;
      // The browser would scroll as well.
      event.preventDefault();
      // Holding the key down is still one press.
      if (!event.repeat) move(step);
    };

    const onWheel = (event: WheelEvent) => {
      // Zooming and scrolling sideways aren't meant for the feed.
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      event.preventDefault();
      move(wheelStep(event, lastWheelAt));
      lastWheelAt = event.timeStamp;
    };

    // The page sees no wheel events over an embed that takes clicks. The browser then scrolls the feed itself,
    // by any distance. As soon as that starts, it becomes one step, like any other turn of the wheel.
    const onScroll = (event: Event) => {
      if (hasArrived(position(), Math.round(position()))) {
        restingAt = Math.round(position());
        return;
      }
      if (target === null && isMouseOverEmbed(root)) {
        isEmbedTurn = true;
        const step = position() > restingAt ? 1 : -1;
        target = restingAt;
        move(step);
      }
      // The embed goes away on the way to the next item, and the page gets the rest of the turn.
      if (isEmbedTurn) lastWheelAt = event.timeStamp;
    };

    // Also fires when a second press replaces the first one's movement, which then isn't over. Once the feed
    // rests on an item, it is over, even if something else, like the Tab key, moved the feed elsewhere.
    const onScrollEnd = () => {
      if (!hasArrived(position(), Math.round(position()))) return;
      target = null;
      isEmbedTurn = false;
    };
    // A finger on the screen takes over from there.
    const onTouchStart = () => {
      target = null;
    };

    // On the window, so that they work wherever the focus and the mouse are.
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("wheel", onWheel, { passive: false });
    root.addEventListener("scroll", onScroll, { passive: true });
    root.addEventListener("scrollend", onScrollEnd);
    root.addEventListener("touchstart", onTouchStart, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("wheel", onWheel);
      root.removeEventListener("scroll", onScroll);
      root.removeEventListener("scrollend", onScrollEnd);
      root.removeEventListener("touchstart", onTouchStart);
    };
  }, [scroller]);
}
