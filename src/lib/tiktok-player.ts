// TikTok's Embed Player: an iframe that is controlled with messages.
// https://developers.tiktok.com/doc/embed-player

const ORIGIN = "https://www.tiktok.com";
/** The value of `onStateChange` while the video plays. */
const PLAYING = 1;

/** Its commands work only after `onReady`. */
export type TikTokPlayer = {
  play(): void;
  pause(): void;
  mute(): void;
  unMute(): void;
  destroy(): void;
};

export type TikTokEvents = {
  onReady: () => void;
  onPlaying: () => void;
  /** The video can't be played: for now, for example after too many requests, or for good, if it was deleted. */
  onError: (isTemporary: boolean) => void;
};

/** Whether a new try can help. `value` is that of an `onPlayerError` message. */
function isTemporaryError(value?: { errorCode?: number }): boolean {
  const code = value?.errorCode ?? 0;
  return code >= 2000 && code < 3000;
}

/** The player's page, with nothing on it but the video, which starts again at its end. */
export function playerUrl(postId: string): string {
  const params = { autoplay: "0", loop: "1", controls: "0", description: "0", music_info: "0", rel: "0" };
  return `${ORIGIN}/player/v1/${postId}?${new URLSearchParams(params)}`;
}

/** Puts a new player into this element, in the place of anything already there. */
export function openTikTokPlayer(parent: HTMLElement, postId: string, events: TikTokEvents): TikTokPlayer {
  const iframe = document.createElement("iframe");
  iframe.title = "TikTok video player";
  iframe.allow = "autoplay";
  iframe.src = playerUrl(postId);

  const onMessage = ({ source, origin, data }: MessageEvent) => {
    if (origin !== ORIGIN || source !== iframe.contentWindow || !data?.["x-tiktok-player"]) return;
    if (data.type === "onPlayerReady") events.onReady();
    if (data.type === "onStateChange" && data.value === PLAYING) events.onPlaying();
    if (data.type === "onPlayerError") events.onError(isTemporaryError(data.value));
  };
  // Before the iframe loads, so that no message is missed.
  window.addEventListener("message", onMessage);
  parent.replaceChildren(iframe);

  const send = (type: string) => iframe.contentWindow?.postMessage({ "x-tiktok-player": true, type }, ORIGIN);
  return {
    play: () => send("play"),
    pause: () => send("pause"),
    mute: () => send("mute"),
    unMute: () => send("unMute"),
    destroy: () => {
      window.removeEventListener("message", onMessage);
      iframe.remove();
    },
  };
}
