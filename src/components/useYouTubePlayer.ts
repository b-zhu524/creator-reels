"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { SoundContext } from "@/components/Sound";
import { loadYouTubeApi, type Player, PLAYER_STATE } from "@/lib/youtube-api";

const PLAYER_VARS = {
  // Browsers only let a video start by itself without sound. `SoundContext` says when it gets some.
  mute: 1,
  // Otherwise iPhones open the video in their own full-screen player.
  playsinline: 1,
  controls: 0,
  disablekb: 1,
  fs: 0,
  iv_load_policy: 3,
  rel: 0,
};

type Options = {
  videoId: string;
  /** Where the video starts, in whole seconds. */
  start: number;
  /** Otherwise the player only gets ready, or pauses if it was playing. */
  isPlaying: boolean;
  /** Called when the browser doesn't let the video play. It should stay the same function. */
  onBlocked: () => void;
  /** Called with false when YouTube can't play the video, and with true when it plays. It should stay the same function. */
  onPlayable: (isPlayable: boolean) => void;
  /** Called at the end of the video. A new function makes a new player, so define it outside the component. */
  onEnded?: (player: Player) => void;
};

/** Puts a YouTube player into the element that gets the `frame` ref. */
export function useYouTubePlayer(options: Options) {
  const { videoId, start, isPlaying, onBlocked, onPlayable, onEnded } = options;
  const frame = useRef<HTMLDivElement>(null);
  /** Whether the video was told to play, and not to pause since. */
  const shouldPlay = useRef(false);
  /** Null until it can be controlled. */
  const [player, setPlayer] = useState<Player | null>(null);
  const [hasStarted, setHasStarted] = useState(false);
  const hasSound = useContext(SoundContext);

  // Before the effect that plays the video, so that it starts with the right sound.
  useEffect(() => {
    if (hasSound) player?.unMute();
    else player?.mute();
  }, [player, hasSound]);

  // Before the effect that destroys the player, because React cleans up in this order.
  useEffect(() => {
    if (!player || !isPlaying) return;
    shouldPlay.current = true;
    player.playVideo();
    return () => {
      shouldPlay.current = false;
      player.pauseVideo();
    };
  }, [player, isPlaying]);

  useEffect(() => {
    const parent = frame.current;
    if (!parent) return;
    let isGone = false;
    let created: Player | undefined;
    const showPlayer = (isPlayable: boolean) => {
      setHasStarted(isPlayable);
      onPlayable(isPlayable);
    };
    loadYouTubeApi().then(
      ({ Player }) => {
        if (isGone) return;
        // The API replaces this element, so it can't be one of React's.
        const placeholder = document.createElement("div");
        parent.append(placeholder);
        const player = new Player(placeholder, {
          videoId,
          playerVars: { ...PLAYER_VARS, start },
          events: {
            onReady: () => {
              if (!isGone) setPlayer(player);
            },
            onStateChange: ({ data }) => {
              if (data === PLAYER_STATE.PLAYING) showPlayer(true);
              if (data === PLAYER_STATE.ENDED) onEnded?.(player);
            },
            onAutoplayBlocked: () => {
              // The report can come late, when another video is already on screen.
              if (shouldPlay.current) onBlocked();
            },
            // Hides YouTube's own error screen, which the card's overlay would partly cover.
            onError: () => showPlayer(false),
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
  }, [videoId, start, onBlocked, onPlayable, onEnded]);

  return { frame, player, hasStarted };
}
