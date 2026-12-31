import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import Database from "better-sqlite3";
import { type BetterSQLite3Database, drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
// Node runs this file without a build step in `pnpm sync`, so local imports need their full path.
import { seedCreators } from "./seed.ts";

export type Db = BetterSQLite3Database & { $client: Database.Database };

const PREPARE_ATTEMPTS = 10;
const PREPARE_PAUSE_MS = 50;

/** Opens a database file, creating it if needed, and brings its tables up to date. */
export function openDatabase(path: string): Db {
  mkdirSync(dirname(path), { recursive: true });
  const db: Db = drizzle(new Database(path));
  try {
    db.$client.pragma("foreign_keys = ON");
    prepare(db);
  } catch (error) {
    db.$client.close();
    throw error;
  }
  return db;
}

/**
 * The server and `pnpm sync` can both start on a new database, and then get in each other's way:
 * switching to WAL doesn't wait for a lock, and Drizzle looks up which migrations are left before
 * it takes one. Both steps are safe to repeat, so the slower process simply tries again.
 */
function prepare(db: Db): void {
  for (let attempt = 1; ; attempt++) {
    try {
      // WAL lets the server read while `pnpm sync` writes.
      db.$client.pragma("journal_mode = WAL");
      migrate(db, { migrationsFolder: join(process.cwd(), "src/lib/db/migrations") });
      return;
    } catch (error) {
      if (attempt === PREPARE_ATTEMPTS) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, PREPARE_PAUSE_MS);
    }
  }
}

// Kept on globalThis, because `next dev` reloads this module on every change.
const cache = globalThis as { creatorReelsDb?: Db };

/** The app's database, opened and seeded on first use so that its settings are read at runtime. */
export function getDb(): Db {
  cache.creatorReelsDb ??= openSeededDatabase();
  return cache.creatorReelsDb;
}

function openSeededDatabase(): Db {
  const db = openDatabase(process.env.DATABASE_PATH || "data/app.db");
  try {
    seedCreators(db, process.env.CREATORS_FILE || "creators.yaml");
  } catch (error) {
    db.$client.close();
    throw error;
  }
  return db;
}
