-- The admin's re-check of kept runs (worker/lib/recheck.ts), Dec 2026: it reads the kept logs a
-- page at a time in (fingerprint, run_id) order, so a page spans few snippets. This index lets
-- each page start where the last stopped instead of reading every best. It also serves every
-- lookup by fingerprint alone, so the index it replaces goes. Old code runs the same with either
-- index, so this can be applied before the code that uses it (the migration rule in
-- docs/leaderboard.md).
CREATE INDEX logs_by_fingerprint_run ON logs (fingerprint, run_id);
DROP INDEX logs_by_fingerprint;
