import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { type FeedItem, sharesPlayer } from "@/lib/feed-item";
import { canMovePlayers, giveUpPlayer, openPlayer, takePlayer } from "@/lib/player-handover";
import type { PlayerEvents, YouTubeApi } from "@/lib/youtube-api";

type FakePlayer = { events: PlayerEvents; isDestroyed: boolean };

let players: FakePlayer[];
/** The iframe of every player. */
let iframe: { isConnected: boolean };

class Player {
  events: PlayerEvents;
  isDestroyed = false;
  constructor(_element: unknown, options: { events: PlayerEvents }) {
    this.events = options.events;
    players.push(this);
  }
  getIframe() {
    return iframe;
  }
  destroy() {
    this.isDestroyed = true;
  }
}
const api = { Player } as unknown as YouTubeApi;

const makeFrame = () => ({ replaceChildren: vi.fn(), moveBefore: vi.fn() });
const asElement = (frame: ReturnType<typeof makeFrame>) => frame as unknown as HTMLElement;
const makeEvents = () => ({
  onReady: vi.fn(),
  onStateChange: vi.fn(),
  onAutoplayBlocked: vi.fn(),
  onError: vi.fn(),
});

const open = (videoId: string, events = makeEvents()) =>
  openPlayer(api, asElement(makeFrame()), { videoId, playerVars: {}, events });

beforeEach(() => {
  players = [];
  iframe = { isConnected: true };
  vi.useFakeTimers();
  vi.stubGlobal("document", { createElement: () => ({}) });
  vi.stubGlobal(
    "Element",
    class {
      moveBefore() {}
    },
  );
});

afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("the next card for the same video takes the player and gets its events", () => {
  const [before, after] = [makeEvents(), makeEvents()];
  const opened = open("a", before);
  players[0]?.events.onReady();
  giveUpPlayer(opened);

  const frame = makeFrame();
  expect(takePlayer(asElement(frame), "a", after)).toBe(opened);
  expect(frame.moveBefore).toHaveBeenCalledWith(iframe, null);
  players[0]?.events.onStateChange({ data: 1 });
  expect(after.onStateChange).toHaveBeenCalledWith({ data: 1 });
  expect(before.onStateChange).not.toHaveBeenCalled();

  vi.runAllTimers();
  expect(players[0]?.isDestroyed).toBe(false);
  expect(takePlayer(asElement(frame), "a", after)).toBeNull();
});

test("a player that no card takes is destroyed", () => {
  const opened = open("a");
  players[0]?.events.onReady();
  giveUpPlayer(opened);
  expect(takePlayer(asElement(makeFrame()), "b", makeEvents())).toBeNull();
  vi.runAllTimers();
  expect(players[0]?.isDestroyed).toBe(true);
});

test.each([
  ["isn't ready", () => {}],
  [
    "has failed",
    () => {
      players[0]?.events.onReady();
      players[0]?.events.onError();
    },
  ],
  [
    "has left the page",
    () => {
      players[0]?.events.onReady();
      iframe.isConnected = false;
    },
  ],
])("a player that %s is destroyed at once", (_, prepare) => {
  const opened = open("a");
  prepare();
  giveUpPlayer(opened);
  expect(players[0]?.isDestroyed).toBe(true);
  expect(takePlayer(asElement(makeFrame()), "a", makeEvents())).toBeNull();
});

test("players can't be moved in a browser without `moveBefore`, or on the server", () => {
  expect(canMovePlayers()).toBe(true);
  vi.stubGlobal("Element", class {});
  expect(canMovePlayers()).toBe(false);
  vi.stubGlobal("Element", undefined);
  expect(canMovePlayers()).toBe(false);
});

test("only another clip of the video on screen shares its player", () => {
  const common = {
    videoTitle: "",
    publishedAt: 0,
    watched: false,
    creator: { id: 1, name: "", avatarUrl: null },
  };
  const clip = (clipId: number, videoId: string): FeedItem => ({
    ...common,
    kind: "clip",
    clipId,
    videoId,
    title: "",
    hook: null,
    segments: [],
  });
  const short: FeedItem = { ...common, kind: "short", videoId: "a" };
  expect(sharesPlayer(clip(1, "a"), clip(2, "a"))).toBe(true);
  expect(sharesPlayer(clip(1, "a"), clip(1, "a"))).toBe(false);
  expect(sharesPlayer(clip(1, "a"), clip(2, "b"))).toBe(false);
  expect(sharesPlayer(short, clip(1, "a"))).toBe(false);
  expect(sharesPlayer(clip(1, "a"), undefined)).toBe(false);
});
