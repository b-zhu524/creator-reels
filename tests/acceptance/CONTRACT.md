# What the acceptance specs expect from the app

SPEC.md says what the app does. This file lists the names the specs use to check it.
Build to these names. Each test runs its own server on a production build, with its own
empty database and creators file (`support/app.ts`).

## Environment variables
| Name | Meaning |
|---|---|
| `DATABASE_PATH` | SQLite file. Default `data/app.db`. Created and migrated on first use |
| `CREATORS_FILE` | Seed list. Default `creators.yaml`. Entries are handles or channel IDs; the list may be empty |
| `YOUTUBE_API_KEY` | Empty or unset means limited mode. In fixture mode any other value works |
| `SOURCES_MODE=fixture` | Sources read `tests/fixtures/` and never use the network |

Read all of these at runtime. Pages that read the database must render per request
(`dynamic = "force-dynamic"`), or `next build` will freeze their content.

## Behaviour
- Seeding happens the first time a database is used, and never again for that database.
- `POST /api/sync` answers with a 2xx status once the sync has finished.
- Changes made in the UI are sent as non-GET requests that answer once the change is saved.
  The page then shows the change without a manual reload.
- Remote images load straight from their own URL (`<Image unoptimized>`), so tests can stub them.

## `/creators`
- A list named "Creators" with exactly one list item per creator, showing their name and avatar.
- A text box named "YouTube channel" and a button "Add creator". Errors appear in an
  element with `role="alert"` inside `<main>`.
- Per creator: a button "Remove" (no confirmation dialog) and a switch "Muted".

## `/`
- Each feed item is an `<article>` that contains the creator's name. Loaded items keep
  their text in the page while off screen; only the players may be lazy.

## Database
- Tables and columns use snake_case names. Specs read `creators`, where one column holds
  the YouTube channel ID.
