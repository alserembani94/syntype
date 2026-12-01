-- Engine versions and replay rules (docs/leaderboard.md, "Replaying runs"), Dec 2026.
-- Expand only: new columns that old code ignores, so this can be applied before the code
-- that uses them is deployed (the migration rule in docs/leaderboard.md).

-- The engine version each kept log was typed with (ENGINE_VERSION in src/lib/runcore.ts).
-- Every log kept before this was typed with version 1.
ALTER TABLE logs ADD COLUMN engine INTEGER NOT NULL DEFAULT 1 CHECK (engine >= 1);

-- The rules a version's runs replay with, kept with it so an archived board's replays
-- don't use today's language rules: its auto-close pairs (the snippet file's compact
-- pairs, as JSON) and its language's word characters (a RegExp source). Null for versions
-- not submitted to since this migration; their replays use the language's rules as they are.
ALTER TABLE snippet_versions ADD COLUMN pairs TEXT;
ALTER TABLE snippet_versions ADD COLUMN word_char TEXT;
