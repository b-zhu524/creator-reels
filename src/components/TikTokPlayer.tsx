"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { SoundContext } from "@/components/Sound";
import type { PlayerProblem } from "@/components/useYouTubeApi";
import { PlayerFrame } from "@/components/YouTubePlayer";
import { openTikTokPlayer, type TikTokPlayer as Player } from "@/lib/tiktok-player";

/** How long the player may take to get ready, and then to start. It doesn't tell if it can't do either. */
const PATIENCE_MS = 10_000;

type Props = {
  /** Fixed for as long as the player exists. */
  postId: string;
  /** Otherwise the player only gets ready, or pauses if it was playing. */
  isPlaying: boolean;
  /** Called when the video should play but can't start. It should stay the same function. */
  onBlocked: () => void;
  /** Called with why the video can't play, or with null when it can. It should stay the same function. */
  onProblem: (problem: PlayerProblem | null) => void;
};

/** Plays a TikTok video in a loop. */
export function TikTokPlayer({ postId, isPlaying, onBlocked, onProblem }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  /** Null until it can be controlled. */
  const [player, setPlayer] = useState<Player | null>(null);
  const [state, setState] = useState<"waiting" | "started" | "failed">("waiting");
  /** Goes up to load the player again. */
  const [attempt, setAttempt] = useState(0);
  /**
   * Whether the player didn't get ready in time, or had a temporary error. The next time the video should play,
   * it is loaded again.
   */
  const hasGivenUp = useRef(false);
  /** The same as `isPlaying`, for the player's events. */
  const shouldPlay = useRef(false);
  const hasSound = useContext(SoundContext);

  // Before the effect that plays the video, because browsers only let it start by itself without sound.
  useEffect(() => {
    if (hasSound) player?.unMute();
    else player?.mute();
  }, [player, hasSound]);

  useEffect(() => {
    shouldPlay.current = isPlaying;
    if (!player || !isPlaying) return;
    player.play();
    return () => player.pause();
  }, [player, isPlaying]);

  useEffect(() => {
    if (!isPlaying || state !== "waiting") return;
    if (!player) onProblem(null);
    if (hasGivenUp.current) {
      hasGivenUp.current = false;
      setAttempt((count) => count + 1);
    }
    const timer = setTimeout(() => {
      if (!player) {
        hasGivenUp.current = true;
        onProblem("player");
      }
      // Shows the play icon, so that one tap tries again.
      onBlocked();
    }, PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [player, isPlaying, state, onBlocked, onProblem]);

  // Not rendered by React, because an iframe in the server's HTML could be ready before anyone listens.
  useEffect(() => {
    if (!frame.current) return;
    let hasFailed = false;
    const opened = openTikTokPlayer(frame.current, postId, {
      onReady: () => {
        // The player can also get ready after an error. That doesn't mean that the video can be played.
        if (hasFailed) return;
        hasGivenUp.current = false;
        setPlayer(opened);
        onProblem(null);
      },
      onPlaying: () => {
        hasGivenUp.current = false;
        setState("started");
        onProblem(null);
      },
      // Both states hide TikTok's own error screen, which the card's overlay would partly cover.
      onError: (isTemporary) => {
        hasFailed = true;
        if (!isTemporary) {
          setState("failed");
          onProblem("video");
          return;
        }
        hasGivenUp.current = true;
        setState("waiting");
        // A card next to the one on screen stays quiet, and tries again when its turn comes.
        if (!shouldPlay.current) return;
        onProblem("player");
        onBlocked();
      },
    });
    return () => {
      opened.destroy();
      setPlayer(null);
      setState("waiting");
    };
  }, [postId, attempt, onBlocked, onProblem]);

  return <PlayerFrame ref={frame} hasStarted={state === "started"} />;
}
