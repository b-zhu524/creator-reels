"use client";

import { useEffect, useRef } from "react";
import type { PlayerProblem } from "@/components/useYouTubeApi";
import { embedMark, loadInstagramEmbeds } from "@/lib/instagram-embed";

type Props = {
  /** The post's own URL. */
  url: string;
  /** Called with why the post can't be shown, or with null while it is loaded. It should stay the same function. */
  onProblem: (problem: PlayerProblem | null) => void;
};

/**
 * Shows an Instagram post. Only the user can play and pause its video, by tapping it. So render this only
 * while the post is on screen: taking it off the page is the one way to stop the video.
 */
export function InstagramEmbed({ url, onProblem }: Props) {
  const frame = useRef<HTMLDivElement>(null);

  // Not rendered by React, because Instagram's script replaces the element.
  useEffect(() => {
    const parent = frame.current;
    if (!parent) return;
    let isGone = false;
    // The Tab key skips the post, whose many links would hold the focus where the page can't see any keys.
    const observer = new MutationObserver(() => {
      for (const iframe of parent.querySelectorAll("iframe")) iframe.tabIndex = -1;
    });
    observer.observe(parent, { childList: true, subtree: true });

    onProblem(null);
    loadInstagramEmbeds().then(
      (embeds) => {
        if (isGone) return;
        // Only now, because the script also looks for posts by itself when it loads.
        parent.replaceChildren(embedMark(url));
        embeds.process();
      },
      () => {
        if (!isGone) onProblem("player");
      },
    );
    return () => {
      isGone = true;
      observer.disconnect();
      parent.replaceChildren();
    };
  }, [url, onProblem]);

  // A tap on the post moves the focus into its iframe, where the arrow keys wouldn't reach the feed.
  useEffect(() => {
    const takeFocusBack = () => {
      // The browser says which element has the focus only after this event.
      setTimeout(() => {
        const focused = document.activeElement;
        if (focused instanceof HTMLIFrameElement && frame.current?.contains(focused)) focused.blur();
      });
    };
    window.addEventListener("blur", takeFocusBack);
    return () => window.removeEventListener("blur", takeFocusBack);
  }, []);

  // Below the buttons at the top of the feed. The post can be narrower than the screen, and its iframe may have
  // margins of its own, which only an important style replaces.
  return (
    <div
      ref={frame}
      className="absolute inset-x-0 top-[calc(max(0.75rem,env(safe-area-inset-top))+6.5rem)] bottom-0 mx-auto max-w-[658px] overflow-clip [&_iframe]:mx-auto!"
    />
  );
}
