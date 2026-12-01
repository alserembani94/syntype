-- Engine versions and replay rules (docs/leaderboard.md, "Replaying runs"), Dec 2026.
-- Expand only: new columns that old code ignores, so this can be applied before the code
-- that uses them is deployed (the migration rule in docs/leaderboard.md).

-- The engine version each kept log was typed with (ENGINE_VERSION in src/lib/runcore.ts).
-- Every log kept before this was typed with version 1.
ALTER TABLE logs ADD COLUMN engine INTEGER NOT NULL DEFAULT 1 CHECK (engine >= 1);

-- The rules each kept log replays with, the ones its run was checked against, as JSON:
-- the snippet's auto-close pairs (the snippet file's compact pairs) and its language's word
-- characters (a RegExp source). Kept with the log, since a language's rules can change while
-- a snippet's text, and so its board, stays the same. Null for logs kept before this.
ALTER TABLE logs ADD COLUMN rules TEXT;

-- The first rules seen for each snippet version after this migration, never overwritten: what
-- a log without its own rules (kept before this migration) replays with. Null for versions not
-- submitted to since; their old logs replay with the language's rules as they are.
ALTER TABLE snippet_versions ADD COLUMN pairs TEXT;
ALTER TABLE snippet_versions ADD COLUMN word_char TEXT;
