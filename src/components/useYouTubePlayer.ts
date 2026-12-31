"use client";

import { type RefObject, useContext, useEffect, useRef, useState } from "react";
import { SoundContext } from "@/components/Sound";
import { canMovePlayers, giveUpPlayer, type OpenPlayer, openPlayer, takePlayer } from "@/lib/player-handover";
import { loadYouTubeApi, type Player, PLAYER_STATE, type PlayerEvents } from "@/lib/youtube-api";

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
  /** Where in the video this card's player starts, in seconds, whether it is new or comes from another card. */
  startAt: RefObject<number>;
  /** Otherwise the player only gets ready, or pauses if it was playing. */
  isPlaying: boolean;
  /** Whether the item on screen has a player with this video, which moves here when this item's turn comes. */
  sharesPlayer: boolean;
  /** Called when the browser doesn't let the video play. It should stay the same function. */
  onBlocked: () => void;
  /** Called with false when YouTube can't play the video, and with true when it plays. It should stay the same function. */
  onPlayable: (isPlayable: boolean) => void;
  /** Called at the end of the video. A new function makes a new player, so define it outside the component. */
  onEnded?: (player: Player) => void;
};

/** Puts a YouTube player into the element that gets the `frame` ref. */
export function useYouTubePlayer(options: Options) {
  const { videoId, startAt, isPlaying, sharesPlayer, onBlocked, onPlayable, onEnded } = options;
  const isWaiting = sharesPlayer && canMovePlayers();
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
    if (!parent || isWaiting) return;
    let isGone = false;
    let opened: OpenPlayer | null = null;
    const showPlayer = (isPlayable: boolean) => {
      setHasStarted(isPlayable);
      onPlayable(isPlayable);
    };
    const events: PlayerEvents = {
      onReady: () => {
        if (!isGone && opened) setPlayer(opened.player);
      },
      onStateChange: ({ data }) => {
        if (data === PLAYER_STATE.PLAYING) showPlayer(true);
        if (data === PLAYER_STATE.ENDED && opened) onEnded?.(opened.player);
      },
      onAutoplayBlocked: () => {
        // The report can come late, when another video is already on screen.
        if (shouldPlay.current) onBlocked();
      },
      // Hides YouTube's own error screen, which the card's overlay would partly cover.
      onError: () => showPlayer(false),
    };
    opened = takePlayer(parent, videoId, events);
    if (opened) {
      opened.player.seekTo(startAt.current, true);
      setPlayer(opened.player);
    } else {
      loadYouTubeApi().then(
        (api) => {
          if (isGone) return;
          const playerVars = { ...PLAYER_VARS, start: Math.floor(startAt.current) };
          opened = openPlayer(api, parent, { videoId, playerVars, events });
        },
        // Without a player, the card still has its image and the link to YouTube.
        () => {},
      );
    }
    return () => {
      isGone = true;
      if (opened) giveUpPlayer(opened);
      setPlayer(null);
      setHasStarted(false);
    };
  }, [videoId, startAt, isWaiting, onBlocked, onPlayable, onEnded]);

  return { frame, player, hasStarted };
}
