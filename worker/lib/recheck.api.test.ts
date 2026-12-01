/**
 * The admin's re-check of kept runs (recheck.ts, POST /api/admin/recheck): honest runs pass,
 * forged ones are listed with their reason, bests over the speed cap without a log are listed,
 * pages walk every log once within a cost budget, one admin_actions row counts it all (a page
 * asked for twice counted once), a log or snippet file that can't be read stops only itself, and
 * nothing else changes.
 * Shared setup in test-api.ts: this file gets its own local D1 with the real migrations.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { handle, type Deps } from './api'
import { ACCESS_HEADER, clearAccessKeys } from './access'
import type { Db } from './db'
import { packLog } from './logs'
import { fakeAccess } from './test-access'
import { deps, env, fpOf, named, PYTHON, RUN_AIDS, runHelpers, seedPlayers, SITE, setUpApi } from './test-api'
import { aidsKey } from '../../src/lib/aids'
import { ENGINE_VERSION, replayLog, resultOf, type LogEntry, type TypingAids } from '../../src/lib/runcore'
import { rulesOf, type CompactPairs } from '../../src/lib/snippetfiles'
import { honestRun } from '../../src/test/harness'
import type { RecheckPage } from '../../src/lib/apiTypes'
import type { SnippetLength } from '../../src/languages/types'
import golden from '../../src/lib/golden-logs.json'

setUpApi()
let db: Db
beforeAll(() => {
  db = env.db
})

const OFF: TypingAids = { autoIndent: false, autoClose: false, autocomplete: false }
const shorts = PYTHON.snippets.filter((s) => s.length === 'short')
const fileOf = (name: string) => [...env.snippetData.values()].find((f) => f.language === 'python' && f.name === name)!

type Rules = { pairs: CompactPairs; wordChar: string }

/**
 * A kept run written straight to the database, as submitRun keeps one: its 'any' best with the
 * result, and its log with the engine version and rules (`rules: null`, a log kept before
 * migration 0007). The result is what the log replays to, unless `wpm` claims more. `versionRules`
 * are the first rules kept with its snippet version.
 */
async function keepRun(run: {
  player: string
  runId: string
  snippet: { name: string; code: string; length: SnippetLength }
  fingerprint: string
  log: LogEntry[]
  aids: TypingAids
  engine?: number
  rules: Rules | null
  replayRules: Rules
  versionRules?: Rules
  wpm?: number
  logBytes?: Uint8Array
}) {
  const engine = run.engine ?? ENGINE_VERSION
  const r = resultOf(replayLog(run.snippet, run.aids, rulesOf({ code: run.snippet.code, ...run.replayRules }, run.aids.autoClose), run.log, engine))
  const at = new Date().toISOString()
  const v = run.versionRules
  await db.batch([
    db
      .prepare(
        "INSERT INTO snippet_versions (fingerprint, language, name, length, code, first_seen_at, pairs, word_char) VALUES (?, 'python', ?, ?, ?, ?, ?, ?) ON CONFLICT (fingerprint) DO NOTHING",
      )
      .bind(run.fingerprint, run.snippet.name, run.snippet.length, run.snippet.code, at, v ? JSON.stringify(v.pairs) : null, v?.wordChar ?? null),
    db
      .prepare(
        "INSERT INTO bests (player_id, fingerprint, aids, language, run_id, wpm, raw_wpm, accuracy, seconds, run_aids, finished_at) VALUES (?, ?, 'any', 'python', ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(run.player, run.fingerprint, run.runId, run.wpm ?? r.wpm, r.rawWpm, r.accuracy, r.seconds, aidsKey(run.aids), at),
    db
      .prepare('INSERT INTO logs (run_id, player_id, fingerprint, log, engine, rules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(run.runId, run.player, run.fingerprint, run.logBytes ?? (await packLog(run.log)), engine, run.rules && JSON.stringify(run.rules), at),
  ])
  return r
}

/** A kept run of one of today's Python snippets (by default with its file's rules kept). */
function keep(
  player: string,
  name: string,
  runId: string,
  log: LogEntry[],
  aids: TypingAids,
  opts: { wpm?: number; fingerprint?: string; rules?: null; logBytes?: Uint8Array } = {},
) {
  const f = fileOf(name)
  const rules = { pairs: f.pairs, wordChar: f.wordChar }
  const { rules: kept, ...rest } = opts
  return keepRun({ player, runId, snippet: f, fingerprint: f.fingerprint, log, aids, rules: kept === null ? null : rules, replayRules: rules, ...rest })
}

interface Golden {
  name: string
  engine: number
  snippet: { name: string; code: string; length: SnippetLength }
  rules: Rules
  aids: TypingAids
  log: LogEntry[]
}
const V1 = (golden as unknown as Golden[]).find((g) => g.engine === 1 && g.name === 'area.py')!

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

    const [forger, inflater, ghost, archivist, broken, veteran, early, ...others] = await seedPlayers([
      'forger',
      'inflater',
      'ghost',
      'archivist',
      'broken',
      'veteran',
      'early',
      'honest-2',
      'honest-3',
      'honest-4',
    ])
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
    // A version-1 log (a golden log) of a snippet the game no longer has, with its rules kept: whether
    // Python has a completion service comes from another Python snippet's file (through index.json).
    await keepRun({
      player: veteran,
      runId: 'run-v1',
      snippet: V1.snippet,
      fingerprint: 'b'.repeat(64),
      log: V1.log,
      aids: V1.aids,
      engine: 1,
      rules: V1.rules,
      replayRules: V1.rules,
    })
    // A log from before migration 0007 (no rules of its own) of a retired snippet whose version kept
    // its first rules: it replays with those. Its kept result claims more than that replay gives.
    const s1 = fileOf(shorts[1].name)
    const s1Rules = { pairs: s1.pairs, wordChar: s1.wordChar }
    await keepRun({
      player: early,
      runId: 'run-pre0007',
      snippet: s1,
      fingerprint: 'c'.repeat(64),
      log: honestRun(PYTHON, shorts[1], OFF, { seed: 6 }).log,
      aids: OFF,
      rules: null,
      replayRules: s1Rules,
      versionRules: s1Rules,
      wpm: 245,
    })
    // More honest runs, with and without their own rules (the snippet's file stands in), for paging.
    for (const [i, p] of others.entries()) {
      const s = shorts[i % shorts.length]
      await keep(p, s.name, `run-honest-${i}`, honestRun(PYTHON, s, OFF, { seed: 20 + i }).log, OFF, { rules: i === 0 ? null : undefined })
    }
  })

  const recheck = (body: unknown, opts: { origin?: string; token?: string | null; assets?: Deps['assets'] } = {}) => {
    const d = deps(access.fetchImpl)
    return handle(
      new Request(`${SITE}/api/admin/recheck`, {
        method: 'POST',
        headers: { ...(opts.token === null ? {} : { [ACCESS_HEADER]: opts.token ?? token }), Origin: opts.origin ?? SITE, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
      { ...d, assets: opts.assets ?? d.assets },
    )
  }
  const page = async (body: unknown, assets?: Deps['assets']) => {
    const res = await recheck(body, { assets })
    expect(res.status, JSON.stringify(await res.clone().json())).toBe(200)
    return (await res.json()) as RecheckPage
  }

  const detailOf = async (id: string) =>
    JSON.parse((await db.prepare('SELECT detail FROM admin_actions WHERE id = ?').bind(id).first<{ detail: string }>())!.detail) as Record<string, unknown>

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
    expect(Object.keys(failed).sort()).toEqual(['run-forged-fast', 'run-inflated', 'run-no-log', 'run-pre0007'])
    expect(failed['run-forged-fast']).toMatchObject({ reason: 'too-fast', hasLog: true, player: { name: 'forger' }, language: 'python', snippet: shorts[1].name })
    expect(failed['run-forged-fast'].why).toMatch(/faster than a person/)
    // Where each replay's rules came from: the log's own, or (a log from before 0007) its snippet version's.
    expect(failed['run-inflated']).toMatchObject({ reason: 'result-mismatch', wpm: 240, rules: 'log' })
    expect(failed['run-pre0007']).toMatchObject({ reason: 'result-mismatch', wpm: 245, rules: 'snippet' })
    expect(failed['run-no-log']).toMatchObject({ reason: 'too-fast', hasLog: false, wpm: 310, player: { name: 'ghost' }, rules: null })
    expect(p.unchecked.map((u) => [u.runId, u.reason]).sort(([a], [b]) => a.localeCompare(b))).toEqual([
      ['run-archived', 'no-rules'],
      ['run-unreadable', 'unreadable'],
    ])
    // The submitted run, the forged two, the version-1 one, the one from before 0007 and the three
    // honest ones were replayed; the version-1 log passed (it isn't listed).
    expect(p.checked).toBe(8)
    expect(p.total).toBe(10)
    expect(p.next).toBeNull()
    // It only reports.
    expect(await boardsNow()).toEqual(before)
    const row = await db.prepare('SELECT * FROM admin_actions WHERE id = ?').bind(p.recheck).first<{ action: string; admin: string; detail: string }>()
    expect(row).toMatchObject({ action: 'recheck', admin: 'owner@example.com' })
    expect(JSON.parse(row!.detail)).toEqual({ checked: 8, failed: 4, unchecked: 2, skipped: 0, done: true, next: null })
  })

  it('goes page by page, each log once, adding each page to the same admin_actions row', async () => {
    const whole = (await walk(12))[0]
    const pages = await walk(1)
    expect(pages).toHaveLength(11)
    expect(pages.map((p) => p.total)).toEqual([10, ...Array(10).fill(null)])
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
    expect(JSON.parse(detail!.detail)).toEqual({ checked: 8, failed: 4, unchecked: 2, skipped: 0, done: true, next: null })
    // One row per re-check: this one, the one above, and the walk(12) here.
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
    for (const body of [{ limit: 0 }, { limit: 13 }, { limit: 1.5 }, { limit: '5' }, { skip: 'yes' }]) expect((await recheck(body)).status, JSON.stringify(body)).toBe(400)
    // A cursor must be one a page gave, and come with its re-check.
    expect((await recheck({ cursor: 'x', recheck: first.recheck })).status).toBe(400)
    expect((await recheck({ cursor: `${'a'.repeat(64)}:run' OR 1=1 --`, recheck: first.recheck })).status).toBe(400)
    expect((await recheck({ cursor: first.next })).status).toBe(400)
    expect((await recheck({ recheck: 'not-a-uuid' })).status).toBe(400)
    expect((await recheck({ recheck: 7 })).status).toBe(400)
    expect((await recheck({ cursor: first.next, recheck: crypto.randomUUID() })).status).toBe(404)
    // Another admin action's id isn't a re-check.
    const other = crypto.randomUUID()
    await db.prepare("INSERT INTO admin_actions (id, action, created_at) VALUES (?, 'hide', ?)").bind(other, new Date().toISOString()).run()
    expect((await recheck({ cursor: first.next, recheck: other })).status).toBe(404)
  })

  it('counts a page asked for again (its answer lost) once', async () => {
    const first = await page({ limit: 2 })
    const second = { cursor: first.next, recheck: first.recheck, limit: 2 }
    const a = await page(second)
    const again = await page(second)
    expect(again).toEqual(a)
    const detail = async () =>
      JSON.parse((await db.prepare('SELECT detail FROM admin_actions WHERE id = ?').bind(first.recheck).first<{ detail: string }>())!.detail) as Record<string, unknown>
    expect(await detail()).toMatchObject({ checked: first.checked + a.checked, next: a.next, done: false })
    // And the re-check goes on from there.
    const third = await page({ cursor: a.next, recheck: first.recheck, limit: 2 })
    expect(await detail()).toMatchObject({ checked: first.checked + a.checked + third.checked, next: third.next })
  })

  it('a snippet file that won’t load stops only the logs that need it', async () => {
    const down: Deps['assets'] = async (path) => {
      if (path.endsWith('/index.json')) throw new Error('assets down')
      return deps().assets(path)
    }
    const p = await page({}, down)
    // The three retired snippets need index.json to learn whether Python has a completion service.
    expect(p.unchecked.map((u) => [u.runId, u.reason]).sort(([a], [b]) => a.localeCompare(b))).toEqual([
      ['run-archived', 'no-snippet'],
      ['run-pre0007', 'no-snippet'],
      ['run-unreadable', 'unreadable'],
      ['run-v1', 'no-snippet'],
    ])
    expect(p.unchecked.find((u) => u.runId === 'run-v1')!.why).toMatch(/couldn’t be read/)
    // The rest were replayed as usual.
    expect(p.checked).toBe(6)
    expect(p.failed.map((f) => f.runId).sort()).toEqual(['run-forged-fast', 'run-inflated', 'run-no-log'])
  })

  it('passes over a log that’s too costly to replay, when asked, without replaying it', async () => {
    const [one, two] = (await db.prepare('SELECT fingerprint, run_id FROM logs ORDER BY fingerprint, run_id LIMIT 2').all<{ fingerprint: string; run_id: string }>()).results
    const first = await page({ skip: true })
    expect(first.checked).toBe(0)
    expect(first.unchecked).toEqual([expect.objectContaining({ runId: one.run_id, reason: 'too-costly', rules: null })])
    expect(first.next).toBe(`${one.fingerprint}:${one.run_id}`)
    const second = await page({ skip: true, cursor: first.next, recheck: first.recheck })
    expect(second.unchecked.map((u) => u.runId)).toEqual([two.run_id])
    // The over-cap best without a log is still listed, on the first page.
    expect(first.failed.map((f) => f.runId)).toEqual(['run-no-log'])
    expect(second.failed).toEqual([])
    // Counted apart from the runs that couldn't be re-checked.
    expect(await detailOf(first.recheck)).toMatchObject({ checked: 0, unchecked: 0, skipped: 2, failed: 1 })
  })

  it('a first page asked for again with its id is the same re-check, counted once', async () => {
    const id = crypto.randomUUID()
    const first = await page({ recheck: id, limit: 3 })
    expect(first.recheck).toBe(id)
    const again = await page({ recheck: id, limit: 3 })
    expect(again.recheck).toBe(id)
    const detail = await detailOf(id)
    expect(detail).toMatchObject({ checked: first.checked, next: first.next, done: false })
    expect((await db.prepare('SELECT count(*) AS n FROM admin_actions WHERE id = ?').bind(id).first<{ n: number }>())!.n).toBe(1)
  })

  it('catches up after a page asked for again with fewer logs, and reaches done', async () => {
    // The first page's answer is lost after the server kept it; the admin page asks again for fewer.
    const id = crypto.randomUUID()
    const lost = await page({ recheck: id, limit: 4 })
    const retried = await page({ recheck: id, limit: 2 })
    expect(retried.next! < lost.next!).toBe(true)
    // From the smaller page's end: behind the kept next, then past it.
    const pages = [retried]
    while (pages.at(-1)!.next) pages.push(await page({ cursor: pages.at(-1)!.next, recheck: id, limit: 3 }))
    const detail = await detailOf(id)
    expect(detail).toMatchObject({ done: true, next: null })
    // Every log counted at most once: no more than a whole walk replays.
    const whole = (await walk())[0]
    expect(detail.checked as number).toBeLessThanOrEqual(whole.checked)
    expect(detail.checked as number).toBeGreaterThanOrEqual(lost.checked)
  })

  it('costs a log by its entries, so a padded log that gzips to little gets a page of its own', async () => {
    // Two logs of Python's longest snippet padded with moves after its last key, up to checkRun's
    // entry cap: a few kilobytes gzipped, as much as an honest log, but over 5,000 entries to replay. Last in order.
    const longest = PYTHON.snippets.reduce((a, b) => (b.code.length > a.code.length ? b : a))
    const honestLog = honestRun(PYTHON, longest, OFF, { seed: 40 }).log
    const padded = [...honestLog, ...Array.from({ length: 4 * longest.code.length + 2000 - honestLog.length }, (): LogEntry => ['m', 'right', 1])]
    expect((await packLog(padded)).byteLength).toBeLessThan((await packLog(honestLog)).byteLength + 1_000)
    const [p1, p2] = await seedPlayers(['padded-1', 'padded-2'])
    for (const [i, player] of [p1, p2].entries()) await keep(player, longest.name, `run-padded-${i}`, padded, OFF, { fingerprint: 'f'.repeat(64) })
    const pages = await walk()
    const ids = (p: RecheckPage) => [...p.failed, ...p.unchecked].map((x) => x.runId)
    // Each padded log on a page of its own; the page before ends where the first starts.
    expect(pages).toHaveLength(3)
    expect(pages[1].next).toBe(`${'f'.repeat(64)}:run-padded-0`)
    expect(pages[2].next).toBeNull()
    expect(pages[0].checked).toBe(8)
    expect(pages[1].checked + pages[2].checked).toBe(2)
    expect(ids(pages[0])).not.toContain('run-padded-0')
  })
})
