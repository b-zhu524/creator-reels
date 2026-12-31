import { readFileSync } from "node:fs";
import { parse } from "yaml";
import type { Db } from "./index.ts";
import { creators } from "./schema.ts";

/**
 * Fills a new database with the creators in `file`. A database is seeded only once, so creators the
 * user has removed don't come back.
 */
export function seedCreators(db: Db, file: string): void {
  if (isSeeded(db)) return;
  const sources = readSources(file);
  db.transaction(
    (tx) => {
      // Another process may have seeded it since the first check.
      if (isSeeded(db)) return;
      for (const source of sources) tx.insert(creators).values({ source, name: source }).run();
      db.$client.pragma("user_version = 1");
    },
    { behavior: "immediate" },
  );
}

/** SQLite keeps `user_version` for the app to use. An empty table could also be an emptied list. */
function isSeeded(db: Db): boolean {
  return db.$client.pragma("user_version", { simple: true }) !== 0;
}

function readSources(file: string): string[] {
  try {
    return parseSources(readFileSync(file, "utf8"));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Can't read the creators in ${file}: ${reason}`, { cause: error });
  }
}

function parseSources(yaml: string): string[] {
  const content: unknown = parse(yaml);
  if (!isRecord(content) || !("creators" in content)) throw new Error('"creators:" is missing');
  // YAML reads "creators:" with nothing below it as null.
  const entries = content.creators ?? [];
  if (!Array.isArray(entries)) throw new Error('"creators:" must be a list');
  return [...new Set(entries.map(parseEntry))];
}

function parseEntry(entry: unknown, index: number): string {
  const source = isRecord(entry) && typeof entry.youtube === "string" ? entry.youtube.trim() : "";
  if (!source) throw new Error(`entry ${index + 1} must look like - youtube: "@handle"`);
  return source;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
