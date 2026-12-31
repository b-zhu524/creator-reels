import { getDb } from "@/lib/db";
import { sync } from "@/lib/sync";

/**
 * Syncs every creator, or only the one whose ID is in the optional parameter `creator`. Answers once
 * the sync is done. Creators that failed are listed in the answer, which is still a 200.
 */
export async function POST(request: Request): Promise<Response> {
  const creator = new URL(request.url).searchParams.get("creator");
  if (creator !== null && !/^\d+$/.test(creator)) {
    return Response.json({ error: "creator must be a creator's ID" }, { status: 400 });
  }
  const creatorId = creator === null ? undefined : Number(creator);
  return Response.json(await sync(getDb(), { creatorId }));
}
