import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { openTikTokPlayer, playerUrl } from "@/lib/tiktok-player";

const ORIGIN = "https://www.tiktok.com";

type Listener = (event: unknown) => void;

const postMessage = vi.fn();
const events = { onReady: vi.fn(), onPlaying: vi.fn(), onError: vi.fn() };
const parent = { replaceChildren: vi.fn() };
let iframe: { contentWindow: { postMessage: typeof postMessage }; remove: () => void };
let listeners: Set<Listener>;

beforeEach(() => {
  vi.clearAllMocks();
  iframe = { contentWindow: { postMessage }, remove: vi.fn() };
  listeners = new Set();
  vi.stubGlobal("document", { createElement: () => iframe });
  vi.stubGlobal("window", {
    addEventListener: (_type: string, listener: Listener) => listeners.add(listener),
    removeEventListener: (_type: string, listener: Listener) => listeners.delete(listener),
  });
});

afterEach(() => vi.unstubAllGlobals());

const open = () => openTikTokPlayer(parent as unknown as HTMLElement, "7123", events);

const message = (type: string, value?: unknown) => ({ "x-tiktok-player": true, type, value });

function receive(data: unknown, from: { source?: unknown; origin?: string } = {}) {
  for (const listener of listeners) listener({ data, source: iframe.contentWindow, origin: ORIGIN, ...from });
}

test("the player shows only the video, in a loop, and waits to be started", () => {
  const url = new URL(playerUrl("7123"));
  expect(url.origin + url.pathname).toBe("https://www.tiktok.com/player/v1/7123");
  expect(Object.fromEntries(url.searchParams)).toMatchObject({ autoplay: "0", loop: "1", controls: "0" });
});

test("the iframe may start videos", () => {
  open();
  expect(iframe).toMatchObject({ src: playerUrl("7123"), allow: "autoplay" });
  expect(parent.replaceChildren).toHaveBeenCalledWith(iframe);
});

test("commands are sent as messages that only TikTok can read", () => {
  const player = open();
  player.mute();
  player.play();
  player.pause();
  player.unMute();
  const expected = ["mute", "play", "pause", "unMute"].map((type) => [message(type), ORIGIN]);
  expect(postMessage.mock.calls).toEqual(expected);
});

test("reports when it is ready, plays or fails", () => {
  open();
  receive(message("onPlayerReady"));
  expect(events.onReady).toHaveBeenCalledTimes(1);

  for (const state of [-1, 3, 2, 0]) receive(message("onStateChange", state));
  expect(events.onPlaying).not.toHaveBeenCalled();
  receive(message("onStateChange", 1));
  expect(events.onPlaying).toHaveBeenCalledTimes(1);

  receive(message("onPlayerError", { errorCode: 1001, errorType: "fixture" }));
  expect(events.onError).toHaveBeenCalledTimes(1);
});

test.each([
  [{ errorCode: 1001 }, false],
  [{ errorCode: 1999 }, false],
  [{ errorCode: 2000 }, true],
  [{ errorCode: 2009, errorType: "rate_limited" }, true],
  [{ errorCode: 2999 }, true],
  [{ errorCode: 3000 }, false],
  [{}, false],
  [undefined, false],
])("tells whether the error %j is temporary", (value, isTemporary) => {
  open();
  receive(message("onPlayerError", value));
  expect(events.onError).toHaveBeenCalledExactlyOnceWith(isTemporary);
});

test("ignores messages from elsewhere and those that aren't the player's", () => {
  open();
  receive(message("onPlayerReady"), { origin: "https://fixture.invalid" });
  receive(message("onPlayerReady"), { source: null });
  receive({ type: "onPlayerReady" });
  receive("onPlayerReady");
  receive(null);
  expect(events.onReady).not.toHaveBeenCalled();
});

test("a destroyed player is gone and says nothing more", () => {
  open().destroy();
  receive(message("onPlayerReady"));
  expect(iframe.remove).toHaveBeenCalled();
  expect(events.onReady).not.toHaveBeenCalled();
});
