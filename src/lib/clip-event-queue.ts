import type { ClipEvent } from "./clip-events.ts";

const SEND_EVERY_MS = 5000;
const ENDPOINT = "/api/clip-events";

/** Collects clip events in the browser and sends them to the server in batches. */
export class ClipEventQueue {
  private events: ClipEvent[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;

  add(event: ClipEvent): void {
    this.events.push(event);
    this.timer ??= setTimeout(() => void this.send(), SEND_EVERY_MS);
  }

  /** The browser delivers this even though the page is going away. */
  sendBeforeLeaving(): void {
    const batch = this.take();
    if (batch.length > 0) navigator.sendBeacon(ENDPOINT, JSON.stringify(batch));
  }

  /** Sends what there is without waiting for more. */
  async send(): Promise<void> {
    const batch = this.take();
    if (batch.length > 0 && !(await isHandled(batch))) {
      // Goes out with the next event. Until then, a server that is down gets no more requests.
      this.events.unshift(...batch);
    }
  }

  private take(): ClipEvent[] {
    clearTimeout(this.timer);
    this.timer = undefined;
    return this.events.splice(0);
  }
}

/** Whether there is no point in sending the batch again: it was saved, or refused as invalid. */
async function isHandled(batch: ClipEvent[]): Promise<boolean> {
  try {
    // `keepalive` lets the request finish if the user leaves the page right now.
    const body = JSON.stringify(batch);
    const response = await fetch(ENDPOINT, { method: "POST", body, keepalive: true });
    return response.status < 500;
  } catch {
    return false;
  }
}
