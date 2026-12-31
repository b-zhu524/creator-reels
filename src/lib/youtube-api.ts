// Loads the official YouTube IFrame Player API, with types for the parts of it the app uses.
// https://developers.google.com/youtube/iframe_api_reference

/** Its methods work only after `onReady`, apart from `getIframe` and `destroy`. */
export type Player = {
  playVideo(): void;
  pauseVideo(): void;
  mute(): void;
  unMute(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getPlayerState(): number;
  getIframe(): HTMLIFrameElement;
  destroy(): void;
};

/** The values of `YT.PlayerState` that the app uses. */
export const PLAYER_STATE = { ENDED: 0, PLAYING: 1 };

export type PlayerEvents = {
  onReady: () => void;
  onStateChange: (event: { data: number }) => void;
  /** The browser refused to start the video, whether by itself or with `playVideo`. */
  onAutoplayBlocked: () => void;
  /** The video can't be played, for example because it was deleted or may not be shown on other sites. */
  onError: () => void;
};

export type PlayerOptions = {
  videoId: string;
  playerVars: Record<string, string | number>;
  events: PlayerEvents;
};

export type YouTubeApi = {
  /** Puts an iframe in the place of the element. */
  Player: new (element: HTMLElement, options: PlayerOptions) => Player;
};

let loading: Promise<YouTubeApi> | undefined;

/** The API, whose script is added to the page the first time. After a failure, the next call tries again. */
export function loadYouTubeApi(): Promise<YouTubeApi> {
  loading ??= addScript().catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

function addScript(): Promise<YouTubeApi> {
  const page = window as Window & { YT?: YouTubeApi; onYouTubeIframeAPIReady?: () => void };
  return new Promise((resolve, reject) => {
    // The script calls this function by its name.
    page.onYouTubeIframeAPIReady = () => resolve(page.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      script.remove();
      reject(new Error("YouTube's player could not be loaded"));
    };
    document.head.append(script);
  });
}
