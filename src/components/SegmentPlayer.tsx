"use client";

import { useEffect, useRef, useState } from "react";
import type { PlayerProblem } from "@/components/useYouTubeApi";
import { useYouTubePlayer } from "@/components/useYouTubePlayer";
import { PlayerFrame } from "@/components/YouTubePlayer";
import { CHECK_MS, CLIP_START, clipLength, clipTime, followClip } from "@/lib/clip-playback";
import type { Segment } from "@/lib/condense/types";
import { PLAYER_STATE } from "@/lib/youtube-api";

type Props = {
  /** Fixed for as long as the player exists, like the segments. */
  videoId: string;
  /** In play order. */
  segments: Segment[];
  /** Otherwise the player only gets ready, or pauses if it was playing. */
  isPlaying: boolean;
  /** Whether the item on screen is another clip of the same video. Its player moves here when this one's turn comes. */
  sharesPlayer: boolean;
  /** Called when the video should play but can't start. It should stay the same function. */
  onBlocked: () => void;
  /** Called with why the video can't play, or with null when it can. It should stay the same function. */
  onProblem: (problem: PlayerProblem | null) => void;
  /**
   * Called while the clip plays, with the seconds of it played since the last call and whether it has
   * reached its end with them. It should stay the same function.
   */
  onProgress: (seconds: number, isRoundOver: boolean) => void;
};

/** Plays a clip's segments one after the other in a loop, with their captions and a progress bar. */
export function SegmentPlayer(props: Props) {
  const { videoId, segments, isPlaying, sharesPlayer, onBlocked, onProblem, onProgress } = props;
  const clipStart = segments[0]?.start ?? 0;
  // Rounded up, so that nothing before the clip plays.
  const start = Math.ceil(clipStart);
  /** Where the clip has got to, in video time. It goes on from there if its player was away in another card. */
  const resumeAt = useRef(start);
  const { frame, player, hasStarted } = useYouTubePlayer({
    videoId,
    startAt: resumeAt,
    isPlaying,
    sharesPlayer,
    onBlocked,
    onProblem,
  });
  const position = useRef(CLIP_START);
  /** How far into the clip the last check was. What the rounding skips doesn't count as played. */
  const lastSeconds = useRef(start - clipStart);
  const [shown, setShown] = useState({ index: 0, seconds: 0 });

  useEffect(() => {
    // A player from another card may still report that clip's time for a moment.
    position.current = { ...position.current, hasArrived: false, waits: 0 };
  }, [player]);

  useEffect(() => {
    if (!player || !isPlaying) return;
    const check = () => {
      const state = player.getPlayerState();
      const hasEnded = state === PLAYER_STATE.ENDED;
      if (state !== PLAYER_STATE.PLAYING && !hasEnded) return;
      // A video can be slightly shorter than its listed length. Its last segment is over then.
      const time = hasEnded ? Infinity : player.getCurrentTime();
      const next = followClip(segments, position.current, time);
      position.current = next.position;
      if (next.seekTo !== undefined) player.seekTo(next.seekTo, true);
      // Still on the way to a segment, so nothing has been played.
      if (!next.position.hasArrived && next.seekTo === undefined) return;
      resumeAt.current = next.seekTo ?? time;
      const seconds = clipTime(segments, next.position, time);
      const isRoundOver = next.isRoundOver ?? false;
      // At the end of a round, the clip time starts again from 0.
      const roundSeconds = isRoundOver ? clipLength(segments) : 0;
      onProgress(roundSeconds + seconds - lastSeconds.current, isRoundOver);
      lastSeconds.current = seconds;
      setShown({ index: next.position.index, seconds });
    };
    const timer = setInterval(check, CHECK_MS);
    return () => clearInterval(timer);
  }, [player, isPlaying, segments, onProgress]);

  return (
    <>
      <PlayerFrame ref={frame} hasStarted={hasStarted} />
      <Caption text={segments[shown.index]?.caption} />
      <ClipProgress seconds={shown.seconds} length={clipLength(segments)} />
    </>
  );
}

function Caption({ text }: { text: string | undefined }) {
  if (!text) return null;
  return (
    <p className="pointer-events-none absolute inset-x-4 bottom-[42%] mx-auto w-fit rounded-xl bg-black/70 px-4 py-2 text-center text-2xl leading-tight font-bold break-words text-balance">
      {text}
    </p>
  );
}

function ClipProgress({ seconds, length }: { seconds: number; length: number }) {
  return (
    <div
      role="progressbar"
      aria-label="Clip progress"
      aria-valuemin={0}
      aria-valuemax={length}
      aria-valuenow={Number(seconds.toFixed(1))}
      aria-valuetext={`${Math.floor(seconds)} of ${Math.round(length)} seconds`}
      className="absolute inset-x-0 bottom-[env(safe-area-inset-bottom)] z-10 h-1 bg-white/30"
    >
      <div
        className="h-full origin-left bg-white transition-transform duration-250 ease-linear"
        style={{ transform: `scaleX(${seconds / length})` }}
      />
    </div>
  );
}
