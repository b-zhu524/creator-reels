import { getDb } from "@/lib/db";
import { sync } from "@/lib/sync";

/** Answers once the sync is done. Creators that failed are listed in the answer, which is still a 200. */
export async function POST(): Promise<Response> {
  return Response.json(await sync(getDb()));
}
