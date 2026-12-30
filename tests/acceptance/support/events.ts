import { type App, expect } from "./app";

export type ClipEvent = {
  clipId: string;
  strategy: string;
  strategyVersion: number;
  event: string;
  valueSec: number | null;
  clipSec: number;
  at: number;
};

/** Every recorded clip event. */
export function clipEvents(app: App): ClipEvent[] {
  const rows = app.query(`
    SELECT clip_id, strategy, strategy_version, event, value_sec, clip_sec, at FROM clip_events`);
  return rows.map((row) => ({
    clipId: String(row.clip_id),
    strategy: String(row.strategy),
    strategyVersion: Number(row.strategy_version),
    event: String(row.event),
    valueSec: row.value_sec === null ? null : Number(row.value_sec),
    clipSec: Number(row.clip_sec),
    at: Number(row.at),
  }));
}

/** Waits until exactly these events are recorded, given as how many there are of each. */
export async function expectEvents(app: App, expected: Record<string, number>): Promise<void> {
  const counts = () => {
    const result: Record<string, number> = {};
    for (const { event } of clipEvents(app)) result[event] = (result[event] ?? 0) + 1;
    return result;
  };
  // The app sends events in batches, up to 5s apart.
  await expect.poll(counts, { timeout: 10_000 }).toEqual(expected);
}
