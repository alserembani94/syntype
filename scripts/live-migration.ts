/**
 * For npm run check:live (check-live.ts): whether the database a site answers
 * from has the newest migration in migrations/. /api/health names the newest
 * one applied (`migration`, from the d1_migrations table wrangler keeps).
 */
import { readdirSync } from 'node:fs'

/** The newest migration file in `dir`, by name (the order wrangler applies them in). */
export function newestMigration(dir: string): string | null {
  return (
    readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .at(-1) ?? null
  )
}

/** What's wrong, in words for whoever ran the check; null when the database is up to date. */
export function migrationProblem(applied: unknown, newest: string | null, local: boolean): string | null {
  if (newest === null || applied === newest) return null
  const apply = `npx wrangler d1 migrations apply syntype ${local ? '--local' : '--remote'}`
  if (applied === undefined) return `the site doesn’t report its migration (deployed before /api/health named it?); expected ${newest}`
  if (applied === null) return `the database has no migration recorded; expected ${newest}. Apply them: ${apply}`
  if (typeof applied !== 'string') return `the site reported migration ${JSON.stringify(applied)}; expected ${newest}`
  return applied < newest
    ? `the database is behind: last migration applied ${applied}, newest in migrations/ ${newest}. Apply them: ${apply}`
    : `the database is ahead of this checkout: last migration applied ${applied}, newest in migrations/ ${newest}. Pull, or check the right site`
}
