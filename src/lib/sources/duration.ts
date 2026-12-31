/** The longest video that counts as a Short. */
const MAX_SHORT_SEC = 180;

const ISO_DURATION = /^P(?=.*\d)(?:(\d+)W)?(?:(\d+)D)?(?:T(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/;

/**
 * Seconds in an ISO 8601 duration such as `PT1H2M3S`, or null if `text` isn't one.
 * YouTube gives `P0D`, so 0 seconds, for a video that is live or hasn't started.
 */
export function parseIsoDuration(text: string): number | null {
  const match = ISO_DURATION.exec(text);
  if (!match) return null;
  const [weeks = 0, days = 0, hours = 0, minutes = 0, seconds = 0] = match
    .slice(1)
    .map((part) => Number(part ?? 0));
  return (((weeks * 7 + days) * 24 + hours) * 60 + minutes) * 60 + seconds;
}

/** Long videos are condensed. A video of unknown length (null) is played whole, like a Short. */
export function classifyVideo(durationSec: number | null): "short" | "long" {
  return durationSec !== null && durationSec > MAX_SHORT_SEC ? "long" : "short";
}
