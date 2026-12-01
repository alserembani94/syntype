import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { migrationProblem, newestMigration } from './live-migration'

describe('the live check’s migration', () => {
  const dir = mkdtempSync(join(tmpdir(), 'syntype-migrations-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it('finds the newest migration file by name, ignoring anything that isn’t SQL', () => {
    expect(newestMigration(dir)).toBeNull()
    for (const f of ['0002_b.sql', '0010_j.sql', '0001_a.sql', 'README.md']) writeFileSync(join(dir, f), '')
    mkdirSync(join(dir, 'zz'))
    expect(newestMigration(dir)).toBe('0010_j.sql')
  })

  it('this checkout’s migrations/ has one', () => {
    expect(newestMigration(join(import.meta.dirname, '../migrations'))).toMatch(/^\d{4}_\w+\.sql$/)
  })

  it('passes only when the database has the newest migration', () => {
    expect(migrationProblem('0007_engine.sql', '0007_engine.sql', false)).toBeNull()
    expect(migrationProblem('0006_extended.sql', '0007_engine.sql', false)).toMatch(
      /behind: last migration applied 0006_extended\.sql, newest in migrations\/ 0007_engine\.sql\. .*--remote/,
    )
    expect(migrationProblem('0006_extended.sql', '0007_engine.sql', true)).toMatch(/--local$/)
    expect(migrationProblem(null, '0007_engine.sql', false)).toMatch(/no migration recorded/)
    expect(migrationProblem(undefined, '0007_engine.sql', false)).toMatch(/doesn’t report its migration/)
    expect(migrationProblem('0008_next.sql', '0007_engine.sql', false)).toMatch(/ahead of this checkout/)
    expect(migrationProblem(7, '0007_engine.sql', false)).toMatch(/reported migration 7/)
  })
})
