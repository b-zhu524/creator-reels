// `pnpm sync`: the same sync as POST /api/sync, from the command line.
import { getDb } from "../src/lib/db/index.ts";
import { syncCreators } from "../src/lib/sync.ts";

const { synced, failed } = await syncCreators(getDb());
console.log(`Synced ${synced} of ${synced + failed.length} creators`);
for (const { name, error } of failed) console.error(`Sync failed for ${name}: ${error}`);
