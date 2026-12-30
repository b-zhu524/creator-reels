import type { BrowserContext, Page } from "@playwright/test";

/** One stretch of uninterrupted playback. */
export type Run = {
  videoId: string;
  /** Where in the video it started and stopped, in seconds. */
  from: number;
  to: number;
  /** When that was, in milliseconds. `stoppedAt` is null while it is still playing. */
  startedAt: number;
  stoppedAt: number | null;
  /** Whether the sound is off, or was off when it stopped. */
  muted: boolean;
};

declare global {
  interface Window {
    YT?: unknown;
    onYouTubeIframeAPIReady?: () => void;
    fakeYouTubeRuns?: () => Run[];
    userHasTouchedPage?: boolean;
  }
}

/** Runs in the browser. `navigator.userActivation` won't do: Playwright's `evaluate` sets it. */
function trackUserInput(): void {
  for (const type of ["pointerdown", "keydown"]) {
    window.addEventListener(type, () => (window.userHasTouchedPage = true), { capture: true });
  }
}

/**
 * Stands in for the YouTube IFrame Player API and records what was played.
 * Runs in the browser, so it can't use anything from outside this function.
 */
function installFakeYouTube(): void {
  const VIDEO_SECONDS = 1200;
  const DELAY_MS = 50;
  const State = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };

  type Listener = (event: { target: unknown; data?: unknown }) => void;
  type Source = string | { videoId: string; startSeconds?: number; endSeconds?: number };
  type Options = {
    videoId?: string;
    playerVars?: Record<string, string | number | undefined>;
    events?: Record<string, Listener>;
  };

  const runs: Run[] = [];

  class Player {
    private iframe: HTMLIFrameElement;
    private listeners = new Map<string, Set<Listener>>();
    private videoId: string;
    private state = State.UNSTARTED;
    private position: number;
    private end: number | undefined;
    private muted: boolean;
    private volume = 100;
    private run: Run | undefined;
    private timer: number | undefined;
    private destroyed = false;

    constructor(target: string | HTMLElement, options: Options = {}) {
      const { videoId = "", playerVars = {}, events = {} } = options;
      const element = typeof target === "string" ? document.getElementById(target) : target;
      if (!element) throw new Error("YT.Player: there is no such element");
      if (element instanceof HTMLIFrameElement) {
        this.iframe = element;
      } else {
        this.iframe = document.createElement("iframe");
        this.iframe.id = element.id;
        this.iframe.className = element.className;
        this.iframe.title = "YouTube video player";
        this.iframe.allow = "autoplay";
        this.iframe.src = `https://www.youtube.com/embed/${videoId}`;
        element.replaceWith(this.iframe);
      }
      for (const [name, listener] of Object.entries(events)) this.addEventListener(name, listener);

      this.videoId = videoId;
      // As in the real API, `start` and `end` are whole seconds.
      this.position = Math.floor(Number(playerVars.start ?? 0));
      this.end = playerVars.end === undefined ? undefined : Math.floor(Number(playerVars.end));
      this.muted = Number(playerVars.mute ?? 0) === 1;

      setTimeout(() => {
        if (this.destroyed) return;
        Object.assign(this, this.playbackMethods());
        this.emit("onReady");
        if (Number(playerVars.autoplay ?? 0) === 1) this.play();
      }, DELAY_MS);
    }

    addEventListener(name: string, listener: Listener) {
      this.listeners.set(name, (this.listeners.get(name) ?? new Set()).add(listener));
    }

    removeEventListener(name: string, listener: Listener) {
      this.listeners.get(name)?.delete(listener);
    }

    getIframe() {
      return this.iframe;
    }

    destroy() {
      this.halt();
      this.destroyed = true;
      this.iframe.remove();
    }

    // The real API adds these to the player only once it is ready.
    private playbackMethods() {
      return {
        playVideo: () => this.play(),
        pauseVideo: () => this.stop(State.PAUSED),
        stopVideo: () => this.stop(State.CUED),
        seekTo: (seconds: number) => {
          const wasPaused = this.state === State.PAUSED;
          this.halt();
          this.position = seconds;
          this.end = undefined;
          if (wasPaused) this.state = State.PAUSED;
          else this.play();
        },
        loadVideoById: (source: Source, startSeconds?: number) => {
          this.open(source, startSeconds);
          this.play();
        },
        cueVideoById: (source: Source, startSeconds?: number) => {
          this.open(source, startSeconds);
          this.setState(State.CUED);
        },
        mute: () => {
          this.muted = true;
        },
        unMute: () => {
          this.muted = false;
          // Browsers pause a video that gets sound before the user has touched the page.
          if (this.run && !window.userHasTouchedPage) this.stop(State.PAUSED);
        },
        isMuted: () => this.muted,
        setVolume: (volume: number) => {
          this.volume = volume;
        },
        getVolume: () => this.volume,
        getCurrentTime: () => this.currentTime(),
        getDuration: () => VIDEO_SECONDS,
        getPlayerState: () => this.state,
        getVideoUrl: () => `https://www.youtube.com/watch?v=${this.videoId}`,
        setSize: () => {},
      };
    }

    private currentTime() {
      if (!this.run) return this.position;
      return this.run.from + (performance.now() - this.run.startedAt) / 1000;
    }

    private open(source: Source, startSeconds = 0) {
      this.halt();
      const video = typeof source === "string" ? { videoId: source, startSeconds } : source;
      this.videoId = video.videoId;
      this.position = video.startSeconds ?? 0;
      this.end = "endSeconds" in video ? video.endSeconds : undefined;
    }

    private play() {
      if (this.state === State.PLAYING || this.state === State.BUFFERING) return;
      // Browsers block autoplay with sound until the user has touched the page.
      if (!this.muted && !window.userHasTouchedPage) return;
      const end = this.end ?? VIDEO_SECONDS;
      if (this.position >= end) this.position = 0;
      this.setState(State.BUFFERING);
      this.timer = window.setTimeout(() => {
        const position = this.position;
        const currentTime = () => this.currentTime();
        const isMuted = () => this.muted;
        const run: Run = {
          videoId: this.videoId,
          from: position,
          startedAt: performance.now(),
          stoppedAt: null,
          // These follow the player until halt() replaces them with their final values.
          get to() {
            return currentTime();
          },
          get muted() {
            return isMuted();
          },
        };
        this.run = run;
        runs.push(run);
        this.timer = window.setTimeout(() => this.stop(State.ENDED), (end - position) * 1000);
        this.setState(State.PLAYING);
      }, DELAY_MS);
    }

    private stop(state: number) {
      this.halt();
      this.setState(state);
    }

    /** Freezes playback at the current position without telling the app. */
    private halt() {
      clearTimeout(this.timer);
      this.position = this.currentTime();
      if (this.run) {
        Object.defineProperty(this.run, "to", { value: this.position, enumerable: true });
        Object.defineProperty(this.run, "muted", { value: this.muted, enumerable: true });
        this.run.stoppedAt = performance.now();
        this.run = undefined;
      }
      this.state = State.UNSTARTED;
    }

    private setState(state: number) {
      this.state = state;
      this.emit("onStateChange", state);
    }

    // Asynchronous, because the real events are messages from the iframe.
    private emit(name: string, data?: unknown) {
      setTimeout(() => {
        if (this.destroyed) return;
        this.listeners.get(name)?.forEach((listener) => listener({ target: this, data }));
      });
    }
  }

  window.fakeYouTubeRuns = () => runs.map((run) => ({ ...run }));
  window.YT = { Player, PlayerState: State, loaded: 1, ready: (callback: () => void) => callback() };
  setTimeout(() => window.onYouTubeIframeAPIReady?.());
}

export async function routeFakeYouTube(context: BrowserContext): Promise<void> {
  await context.addInitScript(trackUserInput);
  await context.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `(${installFakeYouTube.toString()})();`,
    }),
  );
}

/** Everything played on this page so far, oldest first. */
export const playedRuns = (page: Page): Promise<Run[]> =>
  page.evaluate(() => window.fakeYouTubeRuns?.() ?? []);

/** Waits until a video is playing between these two times. */
export async function waitForPlaybackIn(page: Page, start: number, end: number): Promise<void> {
  await page.waitForFunction(
    ([from, to]) =>
      window
        .fakeYouTubeRuns?.()
        .some((run) => run.stoppedAt === null && run.to >= from && run.to < to),
    [start, end] as const,
  );
}

/** Waits until this video is playing. */
export async function waitForVideo(page: Page, videoId: string): Promise<void> {
  await page.waitForFunction(
    (id) => window.fakeYouTubeRuns?.().some((run) => run.stoppedAt === null && run.videoId === id),
    videoId,
  );
}
