/**
 * GET /api/health: the database is up, has its tables, and which migration it
 * was last migrated to (what `npm run check:live` compares with migrations/).
 * Shared setup in test-api.ts: a local D1 with the real migrations, recorded
 * in d1_migrations as wrangler records them.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { handle } from './api'
import type { Db } from './db'
import { deps, env, MIGRATION_FILES, SITE, setUpApi } from './test-api'

setUpApi()
let db: Db
beforeAll(() => {
  db = env.db
})

const health = async () => {
  const res = await handle(new Request(`${SITE}/api/health`), deps())
  return { status: res.status, cache: res.headers.get('Cache-Control'), body: (await res.json()) as Record<string, unknown> }
}

describe('health', () => {
  it('reports the database is up, with its tables and the newest migration applied', async () => {
    const h = await health()
    expect(h.status).toBe(200)
    expect(h.body).toEqual({ ok: true, database: true, tables: true, migration: MIGRATION_FILES.at(-1) })
    expect(MIGRATION_FILES.at(-1)).toMatch(/^\d{4}_\w+\.sql$/)
    // Never cached: a check right after a migration must see it.
    expect(h.cache).toBe('no-store')
  })

  it('names the newest migration by file name, whatever order they were recorded in', async () => {
    await db.prepare("INSERT INTO d1_migrations (name) VALUES ('0000_older.sql')").run()
    expect((await health()).body.migration).toBe(MIGRATION_FILES.at(-1))
    await db.prepare("DELETE FROM d1_migrations WHERE name = '0000_older.sql'").run()
  })

  it('shows only a migration file’s name: anything else in the table is null', async () => {
    await db.prepare("INSERT INTO d1_migrations (name) VALUES ('9999_x.sql; secret=hunter2')").run()
    expect((await health()).body.migration).toBeNull()
    await db.prepare("DELETE FROM d1_migrations WHERE name LIKE '9999_%'").run()
    expect((await health()).body.migration).toBe(MIGRATION_FILES.at(-1))
  })

  it('is null, not a failure, without wrangler’s table', async () => {
    await db.prepare('ALTER TABLE d1_migrations RENAME TO d1_migrations_away').run()
    try {
      const h = await health()
      expect(h.status).toBe(200)
      expect(h.body).toMatchObject({ ok: true, tables: true, migration: null })
    } finally {
      await db.prepare('ALTER TABLE d1_migrations_away RENAME TO d1_migrations').run()
    }
  })
})
