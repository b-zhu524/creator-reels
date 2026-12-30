import type { App } from "./app";

type Segment = { start: number; end: number; caption?: string };

export type Clip = {
  video: string;
  durationSec: number;
  title: string;
  segments: Segment[];
  strategy: string;
  strategyVersion: number;
};

/** Every saved clip, grouped by video title, in the order the clips were saved. */
export function savedClips(app: App): Clip[] {
  const rows = app.query(`
    SELECT videos.title AS video, duration_sec, clips.title, segments_json, strategy, strategy_version
    FROM clips JOIN videos ON videos.id = clips.video_id
    ORDER BY videos.title, clips.rowid`);
  return rows.map((row) => ({
    video: String(row.video),
    durationSec: Number(row.duration_sec),
    title: String(row.title),
    segments: JSON.parse(String(row.segments_json)) as Segment[],
    strategy: String(row.strategy),
    strategyVersion: Number(row.strategy_version),
  }));
}

/** One video's clips as [title, start, end]. Fails on a clip that isn't a single segment. */
export function clipTimes(app: App, video: string): [title: string, start: number, end: number][] {
  return savedClips(app)
    .filter((clip) => clip.video === video)
    .map(({ title, segments }) => {
      const [segment, ...others] = segments;
      if (!segment || others.length > 0) throw new Error(`"${title}" should have one segment`);
      return [title, segment.start, segment.end];
    });
}

/** Deletes every clip except the one with this title, and gives that one these segments. */
export function keepOneClip(app: App, title: string, segments: Segment[]): void {
  app.execute(`
    DELETE FROM clips WHERE title <> '${title}';
    UPDATE clips SET segments_json = '${JSON.stringify(segments)}'`);
  if (savedClips(app).length !== 1) throw new Error(`Expected one clip called "${title}"`);
}

/** How many videos have each condense status. Shorts have none and are left out. */
export function condenseStatuses(app: App): Record<string, number> {
  const rows = app.query(`
    SELECT condense_status AS status, COUNT(*) AS count
    FROM videos WHERE condense_status IS NOT NULL GROUP BY condense_status`);
  return Object.fromEntries(rows.map((row) => [String(row.status), Number(row.count)]));
}
