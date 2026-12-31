"use client";

import { useEffect, useRef, useState } from "react";
import { loadYouTubeApi, type Player } from "@/lib/youtube-api";

const PLAYER_VARS = {
  // Browsers only let a video start by itself without sound.
  mute: 1,
  // Otherwise iPhones open the video in their own full-screen player.
  playsinline: 1,
  controls: 0,
  disablekb: 1,
  fs: 0,
  iv_load_policy: 3,
  rel: 0,
};

type Props = {
  /** Fixed for as long as the player exists. */
  videoId: string;
  /** Otherwise the player only gets ready, or pauses if it was playing. */
  isPlaying: boolean;
};

/** Plays a whole YouTube video in a loop. It is invisible until the video starts, or if it never does. */
export function YouTubePlayer({ videoId, isPlaying }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  /** Null until it can be controlled. */
  const [player, setPlayer] = useState<Player | null>(null);
  const [hasStarted, setHasStarted] = useState(false);

  // Before the effect that destroys the player, because React cleans up in this order.
  useEffect(() => {
    if (!player || !isPlaying) return;
    player.playVideo();
    return () => player.pauseVideo();
  }, [player, isPlaying]);

  useEffect(() => {
    const parent = frame.current;
    if (!parent) return;
    let isGone = false;
    let created: Player | undefined;
    loadYouTubeApi().then(
      ({ Player, PlayerState }) => {
        if (isGone) return;
        // The API replaces this element, so it can't be one of React's.
        const placeholder = document.createElement("div");
        parent.append(placeholder);
        const player = new Player(placeholder, {
          videoId,
          playerVars: PLAYER_VARS,
          events: {
            onReady: () => {
              if (!isGone) setPlayer(player);
            },
            onStateChange: ({ data }) => {
              if (data === PlayerState.PLAYING) setHasStarted(true);
              if (data === PlayerState.ENDED) player.seekTo(0, true);
            },
          },
        });
        created = player;
      },
      // Without a player, the card still has its image and the link to YouTube.
      () => {},
    );
    return () => {
      isGone = true;
      created?.destroy();
      parent.replaceChildren();
    };
  }, [videoId]);

  // `inert` keeps the focus out of the iframe, where the page can't see any keys, and lets swipes through.
  return (
    <div
      ref={frame}
      inert
      className={`absolute inset-0 [&>iframe]:size-full ${hasStarted ? "" : "opacity-0"}`}
    />
  );
}
