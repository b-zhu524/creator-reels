// The condenser contract from CLIPPING.md §1. Changing it is a SPEC change, not a refactor.

export type Segment = {
  /** Seconds, inclusive. */
  start: number;
  /** Seconds, exclusive. */
  end: number;
  /** Always undefined in v1. */
  role?: "hook" | "setup" | "point" | "payoff" | "context";
  /** On-screen text while this segment plays. Always undefined in v1. */
  caption?: string;
};

export type Reel = {
  title: string;
  /** One-liner shown on the card. */
  hook?: string;
  /** Played in array order, which is NOT necessarily time order. */
  segments: Segment[];
  /** For example "heuristic". */
  strategy: string;
  strategyVersion: number;
  /** The strategy's own estimate, 0..1. Always undefined in v1. */
  confidence?: number;
};

export interface ClipStrategy {
  name: string;
  version: number;
  /** Pure apart from injected providers. Must never throw: return [] on failure. */
  generate(input: VideoSignals, opts: { maxReels: number }): Promise<Reel[]>;
}

export type VideoSignals = {
  videoId: string;
  title: string;
  description: string;
  durationSec: number;
  /** Parsed from the description. */
  chapters: { start: number; title: string }[];
  /** Always undefined in v1. */
  transcript?: { start: number; end: number; text: string }[];
};

/** Where transcripts may come from later (CLIPPING.md §3). Never scrape captions or download audio. */
export interface TranscriptProvider {
  /** Undefined when there is no transcript for the video. */
  getTranscript(videoId: string): Promise<VideoSignals["transcript"]>;
}

/** The default provider: no video has a transcript. */
export const noTranscripts: TranscriptProvider = {
  getTranscript: async () => undefined,
};
