"use client";

import { useEffect, useRef, useState } from "react";
import { loadedYouTubeApi, loadYouTubeApi, type YouTubeApi } from "@/lib/youtube-api";

/** Why a card can't play: YouTube refuses the video, or its player couldn't be loaded. */
export type PlayerProblem = "video" | "player";

type Options = {
  /** Whether the card's video should play now. */
  isPlaying: boolean;
  /** Called when the video should play but can't start. It should stay the same function. */
  onBlocked: () => void;
  /** Called with what is wrong, or with null when it is over. It should stay the same function. */
  onProblem: (problem: PlayerProblem | null) => void;
};

/**
 * YouTube's player API, or null until it has loaded. After a failure, it is tried again the next time
 * the video should play. `onBlocked` pauses the video, so that a tap is enough for that.
 */
export function useYouTubeApi({ isPlaying, onBlocked, onProblem }: Options): YouTubeApi | null {
  const [api, setApi] = useState(loadedYouTubeApi);
  const hasFailed = useRef(false);

  useEffect(() => {
    if (api || (hasFailed.current && !isPlaying)) return;
    let isGone = false;
    if (isPlaying) onProblem(null);
    loadYouTubeApi().then(
      (loaded) => {
        if (!isGone) setApi(loaded);
      },
      () => {
        hasFailed.current = true;
        // The cards next to the one on screen stay quiet, and try again when their turn comes.
        if (isGone || !isPlaying) return;
        onProblem("player");
        onBlocked();
      },
    );
    return () => {
      isGone = true;
    };
  }, [api, isPlaying, onBlocked, onProblem]);

  return api;
}
