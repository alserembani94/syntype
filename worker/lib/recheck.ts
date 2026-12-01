/**
 * Re-checking the kept runs (docs/leaderboard.md, "Moderation"): every kept
 * log replayed through today's checkRun, with the engine version it was typed
 * with and the rules kept with it, so runs that passed an older, weaker check
 * show up. It only reports: no run, best or board changes. The admin then uses
 * the usual tools (watch the replay, remove the run) on what it lists.
 *
 * A Worker has little CPU per request (10 ms on the free plan), and a replay
 * costs up to about 1 ms (docs/leaderboard.md, "CPU per submitted run"), so it
 * goes a page of logs at a time, in (fingerprint, run id) order: a page then
 * spans few snippets, so few snippet files are read. The admin page asks for
 * page after page. The first page starts a row in admin_actions; each page
 * adds its counts to it.
 */
import { fail, type Result } from './result'
import type { Db } from './db'
import { checkRun, MAX_SUSTAINED_WPM, REJECTIONS, type Claim } from './runcheck'
import { snippetFor, type Assets } from './runs'
import { unpackLog } from './logs'
import { aidsOf } from '../../src/lib/aids'
import { isEngineVersion } from '../../src/lib/runcore'
import { SNIPPET_DATA_PATH, type CompactPairs, type SnippetFile, type SnippetIndexEntry } from '../../src/lib/snippetfiles'
import type { RecheckFinding, RecheckPage } from '../../src/lib/apiTypes'
import type { SnippetLength } from '../../src/languages/types'

/**
 * Logs per page by default, and at most. 25 typical replays (0.07 ms) take about 2 ms; 25 of the
 * worst (1 ms) would pass the free plan's 10 ms, so when a page fails the admin page asks again
 * for half as many, down to one. Nothing is written until a page's replays are done.
 */
const RECHECK_PAGE = 25
const RECHECK_MAX = 100
/** The most bests over the speed cap without a log listed at once. */
const OVER_CAP_MAX = 200

/** Where the last page stopped: its last log's fingerprint and run id. */
const CURSOR = /^([0-9a-f]{64}):([\w-]{1,128})$/
const RECHECK_ID = /^[0-9a-f-]{36}$/

/** Why a run couldn't be re-checked, beside checkRun's own reasons. */
const UNCHECKED = {
  unreadable: 'Its kept log, or the rules kept with it, can’t be read.',
  'unknown-engine': 'Its log was typed with an engine version this server doesn’t know.',
  'no-rules': 'Neither the log nor its snippet kept the rules it was typed with, and the game no longer has the snippet.',
} as const

interface Row {
  run_id: string
  log: ArrayBuffer
  engine: number
  rules: string | null
  player_id: string
  name: string | null
  wpm: number
  raw_wpm: number
  accuracy: number
  seconds: number
  run_aids: string
  finished_at: string
  fingerprint: string
  language: string
  snippet: string
  length: SnippetLength
  code: string
  pairs: string | null
  word_char: string | null
}

interface Counts {
  checked: number
  failed: number
  unchecked: number
}

/**
 * One page of the re-check. The body: `cursor` (null or left out for the first
 * page; then the `next` the last page gave), `limit` (logs, default
 * RECHECK_PAGE), and `recheck` (the first page's id, on every later page).
 */
export async function recheckPage(db: Db, assets: Assets, admin: string, body: unknown, now: Date): Promise<Result<RecheckPage>> {
  const b = (body ?? {}) as { cursor?: unknown; limit?: unknown; recheck?: unknown }
  const limit = b.limit ?? RECHECK_PAGE
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > RECHECK_MAX) return fail(400, `Ask for 1 to ${RECHECK_MAX} runs at a time.`)
  const cursor = b.cursor ?? null
  const at = cursor === null ? null : typeof cursor === 'string' ? CURSOR.exec(cursor) : null
  if (cursor !== null && !at) return fail(400, 'That’s not where a re-check stopped.')
  const id = b.recheck ?? null
  if (at && (typeof id !== 'string' || !RECHECK_ID.test(id))) return fail(400, 'Say which re-check this page belongs to.')
  if (!at && id !== null) return fail(400, 'A re-check starts without one.')
  if (typeof id === 'string' && !(await db.prepare("SELECT 1 AS found FROM admin_actions WHERE id = ? AND action = 'recheck'").bind(id).first())) {
    return fail(404, 'No such re-check.')
  }

  // Through the (fingerprint, run_id) index (migration 0008), so a page reads its own rows only.
  const page = (where: string) =>
    db.prepare(
      `SELECT l.run_id, l.log, l.engine, l.rules, b.player_id, p.name, b.wpm, b.raw_wpm, b.accuracy, b.seconds, b.run_aids, b.finished_at,
              l.fingerprint, v.language, v.name AS snippet, v.length, v.code, v.pairs, v.word_char
       FROM logs l
       -- A kept log belongs to its player's overall ('any') best on that snippet: the claim it's checked against.
       JOIN bests b ON b.player_id = l.player_id AND b.fingerprint = l.fingerprint AND b.aids = 'any' AND b.run_id = l.run_id
       JOIN players p ON p.id = b.player_id
       JOIN snippet_versions v ON v.fingerprint = l.fingerprint
       ${where} ORDER BY l.fingerprint, l.run_id LIMIT ?`,
    )
  const { results: rows } = await (at ? page('WHERE (l.fingerprint, l.run_id) > (?, ?)').bind(at[1], at[2], limit) : page('').bind(limit)).all<Row>()

  const failed: RecheckFinding[] = []
  const unchecked: RecheckFinding[] = []
  const snippets = snippetSource(assets)
  let checked = 0
  for (const row of rows) {
    const finding = (reason: string, why: string): RecheckFinding => ({
      runId: row.run_id,
      player: { id: row.player_id, name: row.name },
      language: row.language,
      snippet: row.snippet,
      wpm: row.wpm,
      finishedAt: row.finished_at,
      reason,
      why,
      hasLog: true,
    })
    const outcome = await recheckOne(row, snippets)
    if (outcome === 'passed') checked++
    else if (Object.hasOwn(UNCHECKED, outcome.reason)) unchecked.push(finding(outcome.reason, UNCHECKED[outcome.reason as keyof typeof UNCHECKED]))
    else {
      checked++
      failed.push(finding(outcome.reason, REJECTIONS[outcome.reason as keyof typeof REJECTIONS]))
    }
  }

  // Once, on the first page: runs faster than anyone can type, whose logs aren't kept to replay.
  if (!at) failed.push(...(await overCapWithoutLog(db)))

  const counts: Counts = { checked, failed: failed.length, unchecked: unchecked.length }
  const last = rows.at(-1)
  const next = rows.length === limit && last ? `${last.fingerprint}:${last.run_id}` : null
  const recheck = typeof id === 'string' ? id : crypto.randomUUID()
  await record(db, recheck, admin, counts, next === null, now, !at)
  return { ok: true, recheck, checked, failed, unchecked, next, total: at ? null : await keptLogs(db) }
}

/** A kept run through today's check: 'passed', or why not. */
async function recheckOne(row: Row, snippets: ReturnType<typeof snippetSource>): Promise<'passed' | { reason: string }> {
  if (!isEngineVersion(row.engine)) return { reason: 'unknown-engine' }
  if (!/^[01]{3}$/.test(row.run_aids)) return { reason: 'unreadable' }
  const snippet = await snippets(row)
  if (!snippet) return { reason: 'no-rules' }
  const claim: Claim = { wpm: row.wpm, rawWpm: row.raw_wpm, accuracy: row.accuracy, seconds: row.seconds }
  try {
    // checkRun checks the log's shape and caps its length before replaying it.
    const checked = checkRun(snippet, aidsOf(row.run_aids), await unpackLog(row.log), claim, row.engine)
    return checked.ok ? 'passed' : { reason: checked.reason }
  } catch {
    // Not gzip or not JSON, or kept rules of the wrong shape: one run, not the whole page.
    return { reason: 'unreadable' }
  }
}

/**
 * The snippet a kept log replays against, with the rules it was checked with:
 * the log's own (kept since migration 0007); else the first kept with its
 * snippet version; else, as board replays do, the snippet's file if the game
 * still has it. Whether the language has a completion service (which skips the
 * suggestion shape check) isn't kept, so it comes from today's snippet file, or
 * any of the language's files if the game no longer has this one.
 */
function snippetSource(assets: Assets) {
  let index: Promise<SnippetIndexEntry[]> | undefined
  const services = new Map<string, Promise<boolean | null>>()
  // Per page as well as runs.ts's cache, which doesn't keep a fingerprint the game no longer has.
  const files = new Map<string, Promise<SnippetFile | null>>()
  const fileOf = (fingerprint: string) => {
    let file = files.get(fingerprint)
    if (!file) files.set(fingerprint, (file = snippetFor(assets, fingerprint)))
    return file
  }
  const serviceOf = (language: string): Promise<boolean | null> => {
    let found = services.get(language)
    if (!found) {
      found = (async () => {
        index ??= assets(`${SNIPPET_DATA_PATH}/index.json`).then((r) => (r.ok ? (r.json() as Promise<SnippetIndexEntry[]>) : []))
        const entry = (await index).find((e) => e.language === language)
        return entry ? ((await fileOf(entry.fingerprint))?.service ?? null) : null
      })()
      services.set(language, found)
    }
    return found
  }
  return async (row: Row): Promise<SnippetFile | null> => {
    const today = await fileOf(row.fingerprint)
    const rules = keptRules(row) ?? today
    const service = today ? today.service : await serviceOf(row.language)
    if (!rules || service === null) return null
    return { fingerprint: row.fingerprint, language: row.language, name: row.snippet, length: row.length, code: row.code, pairs: rules.pairs, wordChar: rules.wordChar, service }
  }
}

/** The rules kept with the log, else with its snippet version (as runForReplay in boards.ts reads them); null for neither. */
function keptRules(row: Row): { pairs: CompactPairs; wordChar: string } | null {
  try {
    if (row.rules !== null) return JSON.parse(row.rules) as { pairs: CompactPairs; wordChar: string }
    if (row.pairs !== null && row.word_char !== null) return { pairs: JSON.parse(row.pairs) as CompactPairs, wordChar: row.word_char }
  } catch {
    // Not JSON: as if not kept.
  }
  return null
}

/** Bests over the speed cap with no log kept: no replay can clear them. */
async function overCapWithoutLog(db: Db): Promise<RecheckFinding[]> {
  const { results } = await db
    .prepare(
      `SELECT b.run_id, b.player_id, p.name, max(b.wpm) AS wpm, b.finished_at, v.language, v.name AS snippet
       FROM bests b JOIN players p ON p.id = b.player_id JOIN snippet_versions v ON v.fingerprint = b.fingerprint
       WHERE b.wpm > ? AND NOT EXISTS (SELECT 1 FROM logs l WHERE l.run_id = b.run_id)
       GROUP BY b.run_id ORDER BY wpm DESC LIMIT ?`,
    )
    .bind(MAX_SUSTAINED_WPM, OVER_CAP_MAX)
    .all<{ run_id: string; player_id: string; name: string | null; wpm: number; finished_at: string; language: string; snippet: string }>()
  return results.map((r) => ({
    runId: r.run_id,
    player: { id: r.player_id, name: r.name },
    language: r.language,
    snippet: r.snippet,
    wpm: r.wpm,
    finishedAt: r.finished_at,
    reason: 'too-fast',
    why: `Over ${MAX_SUSTAINED_WPM} WPM, and its keystrokes aren’t kept to replay.`,
    hasLog: false,
  }))
}

const keptLogs = async (db: Db) => (await db.prepare('SELECT count(*) AS n FROM logs').first<{ n: number }>())?.n ?? 0

/** The re-check's row in admin_actions: started on the first page, each page's counts added to it. */
function record(db: Db, id: string, admin: string, counts: Counts, done: boolean, now: Date, first: boolean) {
  if (first) {
    return db
      .prepare("INSERT INTO admin_actions (id, action, target_player_id, target_run_id, detail, created_at, admin) VALUES (?, 'recheck', NULL, NULL, ?, ?, ?)")
      .bind(id, JSON.stringify({ ...counts, done }), now.toISOString(), admin)
      .run()
  }
  return db
    .prepare(
      `UPDATE admin_actions SET detail = json_object(
         'checked', json_extract(detail, '$.checked') + ?, 'failed', json_extract(detail, '$.failed') + ?,
         'unchecked', json_extract(detail, '$.unchecked') + ?, 'done', json(?))
       WHERE id = ? AND action = 'recheck'`,
    )
    .bind(counts.checked, counts.failed, counts.unchecked, done ? 'true' : 'false', id)
    .run()
}
