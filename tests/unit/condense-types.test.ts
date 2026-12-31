import { expect, test } from "vitest";
import { noTranscripts, type VideoSignals } from "@/lib/condense/types";
import signals from "../fixtures/condense/signals.json";

test("the default transcript provider has no transcript for any video", async () => {
  // The annotation makes the typecheck fail if the fixtures and the contract drift apart.
  const videos: VideoSignals[] = Object.values(signals);
  expect(videos.length).toBeGreaterThan(0);
  for (const { videoId } of videos) {
    expect(await noTranscripts.getTranscript(videoId)).toBeUndefined();
  }
});
