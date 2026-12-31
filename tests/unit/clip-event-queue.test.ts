import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ClipEventQueue } from "@/lib/clip-event-queue";
import type { ClipEvent } from "@/lib/clip-events";

const event = (clipId: number): ClipEvent => ({ clipId, event: "impression", valueSec: null, at: 1 });

const post = vi.fn<typeof fetch>();
const beacon = vi.fn<Navigator["sendBeacon"]>();
let queue: ClipEventQueue;

const clipIds = (body: unknown) =>
  (JSON.parse(String(body)) as ClipEvent[]).map(({ clipId }) => clipId);
/** The clips whose events each request had. */
const posted = () => post.mock.calls.map(([, init]) => clipIds(init?.body));
const beaconed = () => beacon.mock.calls.map(([, body]) => clipIds(body));

beforeEach(() => {
  vi.useFakeTimers();
  post.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  beacon.mockReset().mockReturnValue(true);
  vi.stubGlobal("fetch", post);
  vi.stubGlobal("navigator", { sendBeacon: beacon });
  queue = new ClipEventQueue();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("sends the events of 5 seconds together, and nothing when there are none", async () => {
  queue.add(event(1));
  await vi.advanceTimersByTimeAsync(4000);
  queue.add(event(2));
  expect(posted()).toEqual([]);
  await vi.advanceTimersByTimeAsync(1000);
  expect(posted()).toEqual([[1, 2]]);
  expect(post.mock.calls[0]?.[0]).toBe("/api/clip-events");

  await vi.advanceTimersByTimeAsync(20_000);
  queue.add(event(3));
  await vi.advanceTimersByTimeAsync(5000);
  expect(posted()).toEqual([[1, 2], [3]]);
});

test.each([
  ["the server can't be reached", () => Promise.reject(new TypeError("Failed to fetch"))],
  ["the server fails", () => Promise.resolve(new Response(null, { status: 500 }))],
])("sends a batch again with the next event if %s", async (_, answer) => {
  post.mockImplementationOnce(answer);
  queue.add(event(1));
  await vi.advanceTimersByTimeAsync(20_000);
  expect(posted()).toEqual([[1]]);
  queue.add(event(2));
  await vi.advanceTimersByTimeAsync(5000);
  expect(posted()).toEqual([[1], [1, 2]]);
});

test("doesn't send a refused batch again", async () => {
  post.mockResolvedValueOnce(new Response(null, { status: 400 }));
  queue.add(event(1));
  await vi.advanceTimersByTimeAsync(5000);
  queue.add(event(2));
  await vi.advanceTimersByTimeAsync(5000);
  expect(posted()).toEqual([[1], [2]]);
});

test("can send a batch without waiting, and keeps it if that fails", async () => {
  await queue.send();
  expect(posted()).toEqual([]);

  post.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  queue.add(event(1));
  await queue.send();
  expect(posted()).toEqual([[1]]);
  await queue.send();
  expect(posted()).toEqual([[1], [1]]);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(posted()).toHaveLength(2);
});

test("sends what is left at once when the page is left, and only once", async () => {
  queue.sendBeforeLeaving();
  expect(beaconed()).toEqual([]);
  queue.add(event(1));
  queue.sendBeforeLeaving();
  expect(beaconed()).toEqual([[1]]);
  await vi.advanceTimersByTimeAsync(5000);
  expect(posted()).toEqual([]);
});
