// `pnpm sync`: the same sync as POST /api/sync, from the command line.
// `pnpm sync --force` also makes new clips for videos that already have current ones.
import { parseArgs } from "node:util";
import { getDb } from "../src/lib/db/index.ts";
import { sync } from "../src/lib/sync.ts";

const { force } = parseArgs({ options: { force: { type: "boolean" } } }).values;
const { creators, clips } = await sync(getDb(), { force });
console.log(`Synced ${creators.synced} of ${creators.synced + creators.failed.length} creators`);
for (const { name, error } of creators.failed) console.error(`Sync failed for ${name}: ${error}`);
console.log(`Made clips from ${clips.condensed} videos`);
for (const { title, error } of clips.failed) {
  console.error(`Couldn't make clips from "${title}": ${error}`);
}
