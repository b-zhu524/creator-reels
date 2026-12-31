import { eq } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { creators } from "./db/schema.ts";
import { parseChannelRef } from "./sources/channel-ref.ts";
import { type Feed, isLimitedMode, readFeed } from "./sources/rss.ts";
import { resolveChannel } from "./sources/youtube.ts";

export type Creator = typeof creators.$inferSelect;
export type FeedMix = Creator["feedMix"];

/** The name of what was added, or an error to show to the user. */
export type AddResult = { added: string } | { error: string };

export function listCreators(db: Db): Creator[] {
  return db.select().from(creators).orderBy(creators.id).all();
}

/** Like `AddResult`, with the new creator's ID, so that their videos can be fetched next. */
export type AddCreatorResult = { added: string; id: number } | { error: string };

/** Finds the channel behind a handle, channel URL or channel ID, and saves it as a creator. */
export async function addCreator(db: Db, input: string): Promise<AddCreatorResult> {
  const source = input.trim();
  let channel: Feed["channel"];
  try {
    channel = await findChannel(source);
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  const { id: channelId, name, avatarUrl } = channel;
  const duplicate = { error: `${name} is already in the list` };
  if (isListed(db, source, channelId)) return duplicate;
  const saved = db
    .insert(creators)
    .values({ source, channelId, name, avatarUrl })
    // A sync in another process can have saved the same channel since the check.
    .onConflictDoNothing({ target: creators.channelId })
    .returning({ id: creators.id })
    .get();
  return saved ? { added: name, id: saved.id } : duplicate;
}

/** Their videos and clips go with them. */
export function removeCreator(db: Db, id: number): void {
  db.delete(creators).where(eq(creators.id, id)).run();
}

export function setMuted(db: Db, id: number, muted: boolean): void {
  db.update(creators).set({ muted }).where(eq(creators.id, id)).run();
}

export function setFeedMix(db: Db, id: number, feedMix: FeedMix): void {
  // The value comes from the browser, and the database would store any text.
  if (!creators.feedMix.enumValues.includes(feedMix)) throw new Error(`Unknown feed mix: ${feedMix}`);
  db.update(creators).set({ feedMix }).where(eq(creators.id, id)).run();
}

async function findChannel(source: string): Promise<Feed["channel"]> {
  return isLimitedMode() ? (await readFeed(source)).channel : resolveChannel(source);
}

/** A creator from creators.yaml has no channel ID until their first sync, only what the file says. */
function isListed(db: Db, source: string, channelId: string): boolean {
  const refs = [channelId, refKey(source)];
  return listCreators(db).some((saved) =>
    saved.channelId === null ? refs.includes(refKey(saved.source)) : saved.channelId === channelId,
  );
}

/** The same for every way to write one handle or channel ID. */
function refKey(source: string): string {
  const ref = parseChannelRef(source);
  if (!ref) return source;
  // YouTube ignores upper and lower case in handles, but not in IDs.
  return "id" in ref ? ref.id : ref.handle.toLowerCase();
}
