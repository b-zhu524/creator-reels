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

/** How long the script may take. It loads a second one, and doesn't tell if that fails. */
export const LOAD_TIMEOUT_MS = 10_000;

let loading: Promise<YouTubeApi> | undefined;
let loaded: YouTubeApi | null = null;
/** How often the script was added to the page. */
let tries = 0;

/** The API, whose script is added to the page the first time. After a failure, the next call tries again. */
export function loadYouTubeApi(): Promise<YouTubeApi> {
  loading ??= addScript().then(
    (api) => (loaded = api),
    (error: unknown) => {
      loading = undefined;
      throw error;
    },
  );
  return loading;
}

/** The API, or null if it hasn't loaded yet. */
export const loadedYouTubeApi = (): YouTubeApi | null => loaded;

function addScript(): Promise<YouTubeApi> {
  const page = window as Window & { YT?: Partial<YouTubeApi>; onYouTubeIframeAPIReady?: () => void };
  // An earlier try got ready after its time was up.
  if (page.YT?.Player) return Promise.resolve(page.YT as YouTubeApi);
  // The script does nothing if it finds what an unfinished one has left behind.
  page.YT = undefined;
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      reject(new Error("YouTube's player could not be loaded"));
    };
    const timer = setTimeout(fail, LOAD_TIMEOUT_MS);
    // The script calls this function by its name.
    page.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      resolve(page.YT as YouTubeApi);
    };
    // With the same address, the browser would wait for an earlier request that hangs instead of sending a new one.
    script.src = `https://www.youtube.com/iframe_api${tries > 0 ? `?retry=${tries}` : ""}`;
    tries++;
    script.onerror = fail;
    document.head.append(script);
  });
}
