import { eq } from "drizzle-orm";
import type { AddResult } from "./creators.ts";
import type { Db } from "./db/index.ts";
import { creators, videos } from "./db/schema.ts";
import { type Post, readPost } from "./sources/oembed.ts";

/** Looks up a TikTok or Instagram video by its URL, and saves it under a creator. */
export async function addPastedVideo(db: Db, creatorId: number, input: string): Promise<AddResult> {
  let post: Post;
  try {
    post = await readPost(input);
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  // The creator can be removed while the video is looked up.
  if (!db.select().from(creators).where(eq(creators.id, creatorId)).get()) {
    return { error: "This creator is no longer in the list" };
  }
  const { id, title, url: originalUrl, thumbnailUrl } = post;
  const { changes } = db
    .insert(videos)
    .values({ id, creatorId, title, kind: "embed", publishedAt: Date.now(), originalUrl, thumbnailUrl })
    .onConflictDoNothing({ target: videos.id })
    .run();
  return changes > 0 ? { added: title } : { error: `This video was already added under ${ownerOf(db, id)}` };
}

function ownerOf(db: Db, videoId: string): string | undefined {
  return db
    .select({ name: creators.name })
    .from(videos)
    .innerJoin(creators, eq(videos.creatorId, creators.id))
    .where(eq(videos.id, videoId))
    .get()?.name;
}
