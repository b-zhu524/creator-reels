// Lets the next card go on with the player of the last one if both show the same video, so that the video isn't loaded again.
import type { Player, PlayerEvents, PlayerOptions, YouTubeApi } from "./youtube-api.ts";

export type OpenPlayer = {
  videoId: string;
  player: Player;
  /** Those of the card that has the player now. */
  events: PlayerEvents;
  /** Whether it is ready and hasn't failed. */
  isUsable: boolean;
};

/** Not in TypeScript's own types yet. Unlike `append`, it doesn't reload an iframe. */
type MovingElement = { moveBefore(node: Element, before: Element | null): void };

/** The player that a card has just given up, until another card takes it. */
let spare: OpenPlayer | null = null;

/** False on the server and in browsers without `moveBefore`. Each card needs its own player there. */
export function canMovePlayers(): boolean {
  return typeof Element !== "undefined" && "moveBefore" in Element.prototype;
}

/** Makes a new player in this element. */
export function openPlayer(api: YouTubeApi, parent: HTMLElement, options: PlayerOptions): OpenPlayer {
  const { videoId, playerVars, events } = options;
  // The API replaces this element, so it can't be one of React's.
  const placeholder = document.createElement("div");
  // Also removes what the API may leave behind when it destroys a player.
  parent.replaceChildren(placeholder);
  const player = new api.Player(placeholder, {
    videoId,
    playerVars,
    events: {
      onReady: () => {
        opened.isUsable = true;
        opened.events.onReady();
      },
      onStateChange: (event) => opened.events.onStateChange(event),
      onAutoplayBlocked: () => opened.events.onAutoplayBlocked(),
      onError: () => {
        opened.isUsable = false;
        opened.events.onError();
      },
    },
  });
  const opened: OpenPlayer = { videoId, player, events, isUsable: false };
  return opened;
}

/** Called when a card no longer needs its player. Unless another card takes it right away, it is destroyed. */
export function giveUpPlayer(opened: OpenPlayer): void {
  // An iframe that has left the page has lost its video.
  if (!canMovePlayers() || !opened.isUsable || !opened.player.getIframe().isConnected) {
    opened.player.destroy();
    return;
  }
  spare = opened;
  setTimeout(() => {
    if (spare !== opened) return;
    spare = null;
    opened.player.destroy();
  });
}

/** Moves the player that was just given up into this element, if it has the right video. It is ready to use. */
export function takePlayer(
  parent: HTMLElement,
  videoId: string,
  events: PlayerEvents,
): OpenPlayer | null {
  if (spare?.videoId !== videoId) return null;
  const taken = spare;
  spare = null;
  (parent as unknown as MovingElement).moveBefore(taken.player.getIframe(), null);
  taken.events = events;
  return taken;
}
