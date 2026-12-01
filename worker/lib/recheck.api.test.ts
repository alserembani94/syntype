/**
 * The admin's re-check of kept runs (recheck.ts, POST /api/admin/recheck): honest runs pass,
 * forged ones are listed with their reason, bests over the speed cap without a log are listed,
 * pages walk every log once, one admin_actions row counts it all, and nothing else changes.
 * Shared setup in test-api.ts: this file gets its own local D1 with the real migrations.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { handle } from './api'
import { ACCESS_HEADER, clearAccessKeys } from './access'
import type { Db } from './db'
import { packLog } from './logs'
import { fakeAccess } from './test-access'
import { deps, env, fpOf, named, PYTHON, RUN_AIDS, runHelpers, seedPlayers, SITE, setUpApi } from './test-api'
import { aidsKey } from '../../src/lib/aids'
import { ENGINE_VERSION, replayLog, resultOf, type LogEntry, type TypingAids } from '../../src/lib/runcore'
import { rulesOf } from '../../src/lib/snippetfiles'
import { honestRun } from '../../src/test/harness'
import type { RecheckPage } from '../../src/lib/apiTypes'

setUpApi()
let db: Db
beforeAll(() => {
  db = env.db
})

const OFF: TypingAids = { autoIndent: false, autoClose: false, autocomplete: false }
const shorts = PYTHON.snippets.filter((s) => s.length === 'short')
const fileOf = (name: string) => [...env.snippetData.values()].find((f) => f.language === 'python' && f.name === name)!

/**
 * A kept run written straight to the database, as submitRun keeps one: its 'any' best with the
 * result, and its log with the engine version and rules. `result` defaults to what the log replays to.
 */
async function keep(
  player: string,
  name: string,
  runId: string,
  log: LogEntry[],
  aids: TypingAids,
  opts: { wpm?: number; fingerprint?: string; code?: string; rules?: string | null; logBytes?: Uint8Array } = {},
) {
  const f = fileOf(name)
  const fingerprint = opts.fingerprint ?? f.fingerprint
  const code = opts.code ?? f.code
  const r = resultOf(replayLog({ name, code: f.code, length: f.length }, aids, rulesOf(f, aids.autoClose), log, ENGINE_VERSION))
  const at = new Date().toISOString()
  const rules = opts.rules === undefined ? JSON.stringify({ pairs: f.pairs, wordChar: f.wordChar }) : opts.rules
  await db.batch([
    db
      .prepare("INSERT INTO snippet_versions (fingerprint, language, name, length, code, first_seen_at) VALUES (?, 'python', ?, ?, ?, ?) ON CONFLICT (fingerprint) DO NOTHING")
      .bind(fingerprint, name, f.length, code, at),
    db
      .prepare(
        "INSERT INTO bests (player_id, fingerprint, aids, language, run_id, wpm, raw_wpm, accuracy, seconds, run_aids, finished_at) VALUES (?, ?, 'any', 'python', ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(player, fingerprint, runId, opts.wpm ?? r.wpm, r.rawWpm, r.accuracy, r.seconds, aidsKey(aids), at),
    db
      .prepare('INSERT INTO logs (run_id, player_id, fingerprint, log, engine, rules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(runId, player, fingerprint, opts.logBytes ?? (await packLog(log)), ENGINE_VERSION, rules, at),
  ])
  return r
}

/** Every key of the snippet typed literally, 16-30 ms apart: the short-snippet exploit of round 2 (runcheck.test.ts). */
const typedAtSpeed = (code: string): LogEntry[] => [...code].map((ch, i): LogEntry => ['k', ch, i === 0 ? 0 : 16 + ((i * 7) % 15)])

/** A snapshot of everything the re-check must leave alone. */
const boardsNow = async () => ({
  bests: (await db.prepare('SELECT * FROM bests ORDER BY player_id, fingerprint, aids').all()).results,
  logs: (await db.prepare('SELECT run_id, player_id, fingerprint, hex(log) AS log, engine, rules FROM logs ORDER BY run_id').all()).results,
  players: (await db.prepare('SELECT * FROM players ORDER BY id').all()).results,
  reports: (await db.prepare('SELECT * FROM reports ORDER BY id').all()).results,
})

describe('re-checking kept runs', () => {
  let token: string
  let access: Awaited<ReturnType<typeof fakeAccess>>
  beforeAll(async () => {
    clearAccessKeys()
    access = await fakeAccess()
    token = await access.token()

    // An honest run, submitted the way the game submits it.
    const snippet = shorts[0]
    const { honestRun: run, submit } = runHelpers(() => ({ snippet, fp: fpOf(snippet) }))
    const honest = await named('recheck-honest')
    const submitted = await submit(honest.session, run(1, 11))
    if (!submitted.body.accepted) throw new Error(`The honest run was turned away: ${submitted.body.reason}`)

    const [forger, inflater, ghost, archivist, broken, ...others] = await seedPlayers(['forger', 'inflater', 'ghost', 'archivist', 'broken', 'honest-2', 'honest-3', 'honest-4'])
    // A forged log: typed far faster than a person can, its result claimed exactly.
    const fast = await keep(forger, shorts[1].name, 'run-forged-fast', typedAtSpeed(fileOf(shorts[1].name).code), OFF)
    if (fast.wpm <= 250) throw new Error('The forged run should be faster than a person can type')
    // An honest log whose kept result claims more than it replays to.
    const s2 = shorts[2]
    await keep(inflater, s2.name, 'run-inflated', honestRun(PYTHON, s2, RUN_AIDS, { seed: 3, acceptSuggestions: false }).log, RUN_AIDS, { wpm: 240 })
    // A best over the speed cap whose log isn't kept.
    const s3 = fileOf(shorts[3].name)
    const at = new Date().toISOString()
    await db.batch([
      db
        .prepare("INSERT INTO snippet_versions (fingerprint, language, name, length, code, first_seen_at) VALUES (?, 'python', ?, ?, ?, ?) ON CONFLICT (fingerprint) DO NOTHING")
        .bind(s3.fingerprint, s3.name, s3.length, s3.code, at),
      db
        .prepare(
          "INSERT INTO bests (player_id, fingerprint, aids, language, run_id, wpm, raw_wpm, accuracy, seconds, run_aids, finished_at) VALUES (?, ?, 'any', 'python', 'run-no-log', 310, 310, 100, 3, '000', ?)",
        )
        .bind(ghost, s3.fingerprint, at),
    ])
    // A log of a snippet the game no longer has, kept before logs had their rules: it can't be replayed faithfully.
    const s0 = shorts[0]
    await keep(archivist, s0.name, 'run-archived', honestRun(PYTHON, s0, OFF, { seed: 4 }).log, OFF, { fingerprint: 'a'.repeat(64), rules: null })
    // A log that isn't gzip.
    await keep(broken, s0.name, 'run-unreadable', honestRun(PYTHON, s0, OFF, { seed: 5 }).log, OFF, { logBytes: new Uint8Array([1, 2, 3]) })
    // More honest runs, with and without their own rules (the snippet's file stands in), for paging.
    for (const [i, p] of others.entries()) {
      const s = shorts[i % shorts.length]
      await keep(p, s.name, `run-honest-${i}`, honestRun(PYTHON, s, OFF, { seed: 20 + i }).log, OFF, { rules: i === 0 ? null : undefined })
    }
  })

  const recheck = (body: unknown, opts: { origin?: string; token?: string | null } = {}) =>
    handle(
      new Request(`${SITE}/api/admin/recheck`, {
        method: 'POST',
        headers: { ...(opts.token === null ? {} : { [ACCESS_HEADER]: opts.token ?? token }), Origin: opts.origin ?? SITE, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
      deps(access.fetchImpl),
    )
  const page = async (body: unknown) => {
    const res = await recheck(body)
    expect(res.status, JSON.stringify(await res.clone().json())).toBe(200)
    return (await res.json()) as RecheckPage
  }

  /** Every page, `limit` logs at a time. */
  async function walk(limit?: number) {
    const pages = [await page(limit === undefined ? {} : { limit })]
    while (pages.at(-1)!.next) pages.push(await page({ cursor: pages.at(-1)!.next, recheck: pages[0].recheck, limit }))
    return pages
  }

  it('is for the admin only, from the admin page', async () => {
    expect((await recheck({}, { token: null })).status).toBe(403)
    expect((await recheck({}, { origin: 'https://evil.example' })).status).toBe(403)
  })

  it('lists forged runs, over-cap bests without a log, and runs it can’t re-check; honest runs pass; nothing changes', async () => {
    const before = await boardsNow()
    const pages = await walk()
    expect(pages).toHaveLength(1)
    const [p] = pages
    const failed = Object.fromEntries(p.failed.map((f) => [f.runId, f]))
    expect(Object.keys(failed).sort()).toEqual(['run-forged-fast', 'run-inflated', 'run-no-log'])
    expect(failed['run-forged-fast']).toMatchObject({ reason: 'too-fast', hasLog: true, player: { name: 'forger' }, language: 'python', snippet: shorts[1].name })
    expect(failed['run-forged-fast'].why).toMatch(/faster than a person/)
    expect(failed['run-inflated']).toMatchObject({ reason: 'result-mismatch', wpm: 240 })
    expect(failed['run-no-log']).toMatchObject({ reason: 'too-fast', hasLog: false, wpm: 310, player: { name: 'ghost' } })
    expect(p.unchecked.map((u) => [u.runId, u.reason]).sort(([a], [b]) => a.localeCompare(b))).toEqual([
      ['run-archived', 'no-rules'],
      ['run-unreadable', 'unreadable'],
    ])
    // The submitted run, the forged two and the three honest ones were replayed.
    expect(p.checked).toBe(6)
    expect(p.total).toBe(8)
    expect(p.next).toBeNull()
    // It only reports.
    expect(await boardsNow()).toEqual(before)
    const row = await db.prepare('SELECT * FROM admin_actions WHERE id = ?').bind(p.recheck).first<{ action: string; admin: string; detail: string }>()
    expect(row).toMatchObject({ action: 'recheck', admin: 'owner@example.com' })
    expect(JSON.parse(row!.detail)).toEqual({ checked: 6, failed: 3, unchecked: 2, done: true })
  })

  it('goes page by page, each log once, adding each page to the same admin_actions row', async () => {
    const whole = (await walk(100))[0]
    const pages = await walk(1)
    expect(pages).toHaveLength(9)
    expect(pages.map((p) => p.total)).toEqual([8, ...Array(8).fill(null)])
    expect(new Set(pages.map((p) => p.recheck)).size).toBe(1)
    const ids = (k: 'failed' | 'unchecked', ps: RecheckPage[]) => ps.flatMap((p) => p[k].map((f) => f.runId)).sort()
    expect(ids('failed', pages)).toEqual(ids('failed', [whole]))
    expect(ids('unchecked', pages)).toEqual(ids('unchecked', [whole]))
    // The over-cap best without a log only on the first page.
    expect(
      pages
        .slice(1)
        .flatMap((p) => p.failed)
        .filter((f) => !f.hasLog),
    ).toEqual([])
    expect(pages.reduce((n, p) => n + p.checked, 0)).toBe(whole.checked)
    const detail = await db.prepare('SELECT detail FROM admin_actions WHERE id = ?').bind(pages[0].recheck).first<{ detail: string }>()
    expect(JSON.parse(detail!.detail)).toEqual({ checked: 6, failed: 3, unchecked: 2, done: true })
    // One row per re-check: this one, the one above, and the walk(100) here.
    expect((await db.prepare("SELECT count(*) AS n FROM admin_actions WHERE action = 'recheck'").first<{ n: number }>())!.n).toBe(3)
    // Its own log line reads as a re-check, newest first.
    const log = (await (await handle(new Request(`${SITE}/api/admin/actions`, { headers: { [ACCESS_HEADER]: token } }), deps(access.fetchImpl))).json()) as {
      actions: { action: string; detail: string }[]
    }
    expect(log.actions[0]).toMatchObject({ action: 'recheck' })
  })

  it('a stopped re-check stays marked unfinished', async () => {
    const first = await page({ limit: 2 })
    expect(first.next).not.toBeNull()
    const detail = await db.prepare('SELECT detail FROM admin_actions WHERE id = ?').bind(first.recheck).first<{ detail: string }>()
    expect(JSON.parse(detail!.detail)).toMatchObject({ done: false })
  })

  it('turns away a bad page request before reading any log', async () => {
    const first = await page({ limit: 1 })
    for (const body of [{ limit: 0 }, { limit: 101 }, { limit: 1.5 }, { limit: '5' }]) expect((await recheck(body)).status, JSON.stringify(body)).toBe(400)
    // A cursor must be one a page gave, and come with its re-check.
    expect((await recheck({ cursor: 'x', recheck: first.recheck })).status).toBe(400)
    expect((await recheck({ cursor: `${'a'.repeat(64)}:run' OR 1=1 --`, recheck: first.recheck })).status).toBe(400)
    expect((await recheck({ cursor: first.next })).status).toBe(400)
    expect((await recheck({ recheck: first.recheck })).status).toBe(400)
    expect((await recheck({ cursor: first.next, recheck: crypto.randomUUID() })).status).toBe(404)
    // Another admin action's id isn't a re-check.
    const other = crypto.randomUUID()
    await db.prepare("INSERT INTO admin_actions (id, action, created_at) VALUES (?, 'hide', ?)").bind(other, new Date().toISOString()).run()
    expect((await recheck({ cursor: first.next, recheck: other })).status).toBe(404)
  })
})
