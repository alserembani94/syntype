/**
 * Deleting an account, checked against the schema itself rather than a list
 * of tables written by hand: every column that links a row to a player (a
 * foreign key to players, or a column named like one) is found in the real
 * database, a row is seeded into each, the account is deleted, and nothing of
 * the player may remain, except as docs/leaderboard.md ("Privacy") says.
 * A new table or column that names a player fails here until its rule is
 * written down below, and account.ts deletes it.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { handle, SESSION_COOKIE } from './api'
import type { Db } from './db'
import { deps, env, named, setUpApi, SITE } from './test-api'

setUpApi()
let db: Db
beforeAll(() => {
  db = env.db
})

/**
 * What deleting an account does to each player-linked column:
 *   gone    no row of theirs is left
 *   nulled  rows stay, with the column emptied (reports they made, anonymised)
 *   kept    rows stay as they are (the moderation log keeps what was done to an
 *           account id, with names removed from renames)
 */
const AFTER_DELETION: Record<string, 'gone' | 'nulled' | 'kept'> = {
  'players.id': 'gone',
  'bests.player_id': 'gone',
  'logs.player_id': 'gone',
  'reports.reporter_id': 'nulled',
  'reports.target_player_id': 'gone',
  'admin_actions.target_player_id': 'kept',
}

const PLAYER_COLUMN = /(^|_)player_id$|^reporter_id$/

/** Every column that names a player: by foreign key to players(id), or by name. */
async function playerColumns(): Promise<string[]> {
  const tables = (
    await db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'd1_migrations'")
      .all<{ name: string }>()
  ).results.map((t) => t.name)
  const found = new Set<string>(['players.id'])
  for (const t of tables) {
    const columns = (await db.prepare('SELECT name FROM pragma_table_info(?)').bind(t).all<{ name: string }>()).results
    for (const c of columns) if (PLAYER_COLUMN.test(c.name)) found.add(`${t}.${c.name}`)
    const keys = (await db.prepare('SELECT "from" AS col, "table" AS target FROM pragma_foreign_key_list(?)').bind(t).all<{ col: string; target: string }>()).results
    for (const k of keys) if (k.target === 'players') found.add(`${t}.${k.col}`)
  }
  return [...found].sort()
}

const count = async (table: string, where: string, ...binds: unknown[]) =>
  (await db
    .prepare(`SELECT count(*) AS n FROM ${table} WHERE ${where}`)
    .bind(...binds)
    .first<{ n: number }>())!.n

describe('deleting an account', () => {
  it('every player-linked column in the schema has a rule', async () => {
    expect(await playerColumns()).toEqual(Object.keys(AFTER_DELETION).sort())
  })

  it('leaves nothing of the player, as each column’s rule says', async () => {
    const doomed = await named('doomed-player')
    const other = await named('other-player')
    const at = new Date().toISOString()
    const fp = 'd'.repeat(64)
    // A row in every table that names a player, linked to the one being deleted (and one of the other player's, which stays).
    await db.batch([
      db.prepare("INSERT INTO snippet_versions (fingerprint, language, name, length, code, first_seen_at) VALUES (?, 'python', 'gone.py', 'short', 'pass', ?)").bind(fp, at),
      ...[doomed, other].flatMap((p, i) => [
        db
          .prepare(
            "INSERT INTO bests (player_id, fingerprint, aids, language, run_id, wpm, raw_wpm, accuracy, seconds, run_aids, finished_at) VALUES (?, ?, 'any', 'python', ?, 50, 50, 100, 5, '110', ?)",
          )
          .bind(p.id, fp, `del-run-${i}`, at),
        db.prepare('INSERT INTO logs (run_id, player_id, fingerprint, log, created_at) VALUES (?, ?, ?, ?, ?)').bind(`del-run-${i}`, p.id, fp, new Uint8Array([1]), at),
      ]),
      db
        .prepare(
          "INSERT INTO reports (id, reporter_id, target_player_id, target_run_id, reason, note, created_at) VALUES ('by-doomed', ?, ?, 'del-run-1', 'cheating', 'too fast', ?)",
        )
        .bind(doomed.id, other.id, at),
      db
        .prepare("INSERT INTO reports (id, reporter_id, target_player_id, target_run_id, reason, note, created_at) VALUES ('about-doomed', ?, ?, 'del-run-0', 'name', null, ?)")
        .bind(other.id, doomed.id, at),
      db
        .prepare(
          "INSERT INTO admin_actions (id, action, target_player_id, target_run_id, detail, created_at, admin) VALUES ('renamed-doomed', 'rename', ?, null, 'old-name → doomed-player', ?, 'owner@example.com')",
        )
        .bind(doomed.id, at),
    ])
    for (const column of Object.keys(AFTER_DELETION)) {
      const [table, col] = column.split('.')
      expect(await count(table, `${col} = ?`, doomed.id), `seeded ${column}`).toBeGreaterThan(0)
    }

    const res = await handle(
      new Request(`${SITE}/api/me/delete`, {
        method: 'POST',
        headers: { Cookie: `${SESSION_COOKIE}=${doomed.session}`, Origin: SITE, 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: 'doomed-player' }),
      }),
      deps(),
    )
    expect(res.status).toBe(200)

    for (const [column, rule] of Object.entries(AFTER_DELETION)) {
      const [table, col] = column.split('.')
      const left = await count(table, `${col} = ?`, doomed.id)
      expect(rule === 'kept' ? left > 0 : left === 0, `${column} (${rule}): ${left} rows left`).toBe(true)
    }
    // The report they made stays, without them; the one about them is gone.
    expect(await db.prepare("SELECT reporter_id, target_player_id FROM reports WHERE id = 'by-doomed'").first()).toEqual({ reporter_id: null, target_player_id: other.id })
    expect(await count('reports', "id = 'about-doomed'")).toBe(0)
    // The moderation log keeps the rename, but not their names.
    expect(await db.prepare("SELECT detail FROM admin_actions WHERE id = 'renamed-doomed'").first()).toEqual({ detail: null })
    // The other player's rows are untouched.
    for (const table of ['players', 'bests', 'logs']) expect(await count(table, `${table === 'players' ? 'id' : 'player_id'} = ?`, other.id), table).toBe(1)
  })
})
