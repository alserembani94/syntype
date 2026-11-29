-- The "extended" length (snippets over 800 characters), Nov 2026.
-- The length column's CHECK only allowed short, medium and long, and SQLite can't change a
-- CHECK in place. Rebuilding the table would drop it, which other tables' foreign keys
-- forbid, so the column is replaced instead: a new one with the new CHECK, filled, then
-- the old one dropped and the new one renamed. Nothing referencing the table changes.
ALTER TABLE snippet_versions ADD COLUMN length_new TEXT NOT NULL DEFAULT 'short'
  CHECK (length_new IN ('short', 'medium', 'long', 'extended'));

-- A version's length follows its text (lengthOf in src/languages/types.ts): every version
-- over 800 characters, current or archived, is extended. Snippets are ASCII, so length()
-- counts the characters the game does.
UPDATE snippet_versions SET length_new = CASE WHEN length(code) > 800 THEN 'extended' ELSE length END;

ALTER TABLE snippet_versions DROP COLUMN length;
ALTER TABLE snippet_versions RENAME COLUMN length_new TO length;
