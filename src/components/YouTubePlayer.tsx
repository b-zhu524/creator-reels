"use client";

import type { Ref } from "react";
import type { PlayerProblem } from "@/components/useYouTubeApi";
import { useYouTubePlayer } from "@/components/useYouTubePlayer";
import type { Player } from "@/lib/youtube-api";

type Props = {
  /** Fixed for as long as the player exists. */
  videoId: string;
  /** Otherwise the player only gets ready, or pauses if it was playing. */
  isPlaying: boolean;
  /** Called when the video should play but can't start. It should stay the same function. */
  onBlocked: () => void;
  /** Called with why the video can't play, or with null when it can. It should stay the same function. */
  onProblem: (problem: PlayerProblem | null) => void;
};

const BEGINNING = { current: 0 };
const playAgain = (player: Player) => player.seekTo(0, true);

/** Plays a whole YouTube video in a loop. */
export function YouTubePlayer({ videoId, isPlaying, onBlocked, onProblem }: Props) {
  const { frame, hasStarted } = useYouTubePlayer({
    videoId,
    startAt: BEGINNING,
    isPlaying,
    sharesPlayer: false,
    onBlocked,
    onProblem,
    onEnded: playAgain,
  });
  return <PlayerFrame ref={frame} hasStarted={hasStarted} />;
}

/** Holds the player's iframe. It is invisible until the video starts, and if it can't be played. */
export function PlayerFrame({ ref, hasStarted }: { ref: Ref<HTMLDivElement>; hasStarted: boolean }) {
  // `inert` keeps the focus out of the iframe, where the page can't see any keys, and lets swipes through.
  return (
    <div
      ref={ref}
      inert
      className={`absolute inset-0 [&>iframe]:size-full ${hasStarted ? "" : "opacity-0"}`}
    />
  );
}
