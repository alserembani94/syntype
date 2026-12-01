/**
 * Re-checking the kept runs (docs/leaderboard.md, "Moderation"): every kept
 * log replayed through today's checkRun, with the engine version it was typed
 * with and the rules kept with it, so runs that passed an older, weaker check
 * show up. It only reports: no run, best or board changes. The admin then uses
 * the usual tools (watch the replay, remove the run) on what it lists.
 *
 * A Worker has 10 ms of CPU per request on the free plan, and the clock
 * doesn't move during CPU work, so a page is sized by an estimate of its cost
 * (PAGE_BUDGET) and the admin page asks for page after page. Logs go in
 * (fingerprint, run id) order, so a page spans few snippets and reads few
 * snippet files. The first page starts a row in admin_actions; each page adds
 * its counts to it, once.
 */
import { fail, type Result } from './result'
import type { Db } from './db'
import { checkRun, MAX_SUSTAINED_WPM, REJECTIONS, type Claim } from './runcheck'
import { snippetFor, type Assets } from './runs'
import { unpackLog } from './logs'
import { aidsOf } from '../../src/lib/aids'
import { isEngineVersion } from '../../src/lib/runcore'
import { SNIPPET_DATA_PATH, type CompactPairs, type SnippetFile, type SnippetIndexEntry } from '../../src/lib/snippetfiles'
import type { RecheckFinding, RecheckPage, RecheckRules } from '../../src/lib/apiTypes'
import type { SnippetLength } from '../../src/languages/types'

/** Logs a page reads at most, and by default (the admin page halves it after a failed page). */
const RECHECK_MAX = 12
/**
 * A page's replays stop once their estimated CPU cost, in microseconds, passes PAGE_BUDGET. A
 * log is unpacked first (gunzip and JSON.parse cost little next to a replay), then costed by its
 * entries: LOG_BASE + PER_ENTRY × entries. Its gzipped size doesn't do: a forged log padded with
 * repeated keys or moves gzips to almost nothing. Measured (warm, on a laptop, December 2026)
 * on the longest, a mid-length and the shortest snippets, honest and padded to checkRun's
 * entry cap with moves or with key-and-Backspace pairs: replay 0.09 to 0.77 µs an entry, and
 * unpacking about 0.2 µs an entry plus a fixed part. So a short honest log costs about 350, the
 * longest honest one about 2,500, and one padded to the cap 2,500 to 11,000: a page holds about
 * 14 short logs, 2 of the longest, or one padded log. A page always replays at least one log; one
 * too costly even alone is passed over with `skip`.
 */
const PAGE_BUDGET = 5_000
const LOG_BASE = 200
const PER_ENTRY = 1
/** The most bests over the speed cap without a log listed at once. */
const OVER_CAP_MAX = 200

/** Where the last page stopped: its last log's fingerprint and run id. */
const CURSOR = /^([0-9a-f]{64}):([\w-]{1,128})$/
/** A re-check's id: a UUID, chosen by the admin page so that a first page asked for again reuses it. */
const RECHECK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** Why a run couldn't be re-checked, beside checkRun's own reasons. */
const UNCHECKED = {
  unreadable: 'Its kept log, or the rules kept with it, can’t be read.',
  'unknown-engine': 'Its log was typed with an engine version this server doesn’t know.',
  'no-rules': 'Neither the log nor its snippet kept the rules it was typed with, and the game no longer has the snippet.',
  'no-snippet': 'Its snippet’s file couldn’t be read just now. Re-check again later.',
  'too-costly': 'Passed over: replaying it took longer than a request may. Watch the replay.',
} as const
type Unchecked = keyof typeof UNCHECKED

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

/** A page's counts, as admin_actions keeps them: `unchecked` without the logs passed over (`skipped`). */
interface Counts {
  checked: number
  failed: number
  unchecked: number
  skipped: number
}

const KEPT = `FROM logs l
       -- A kept log belongs to its player's overall ('any') best on that snippet: the claim it's checked against.
       JOIN bests b ON b.player_id = l.player_id AND b.fingerprint = l.fingerprint AND b.aids = 'any' AND b.run_id = l.run_id
       JOIN players p ON p.id = b.player_id
       JOIN snippet_versions v ON v.fingerprint = l.fingerprint`

/**
 * One page of the re-check. The body: `recheck` (its id, a UUID the admin page
 * chooses; left out, the server chooses one), `cursor` (null or left out for
 * the first page; then the `next` the last page gave), `limit` (logs, at most
 * RECHECK_MAX), and `skip`: list the next log as too costly, without replaying
 * it (when even a page of one fails).
 */
export async function recheckPage(db: Db, assets: Assets, admin: string, body: unknown, now: Date): Promise<Result<RecheckPage>> {
  const b = (body ?? {}) as { cursor?: unknown; limit?: unknown; recheck?: unknown; skip?: unknown }
  const limit = b.limit ?? RECHECK_MAX
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > RECHECK_MAX) return fail(400, `Ask for 1 to ${RECHECK_MAX} runs at a time.`)
  if (b.skip !== undefined && typeof b.skip !== 'boolean') return fail(400, 'Skip is true or false.')
  const skip = b.skip === true
  const cursor = b.cursor ?? null
  const at = cursor === null ? null : typeof cursor === 'string' ? CURSOR.exec(cursor) : null
  if (cursor !== null && !at) return fail(400, 'That’s not where a re-check stopped.')
  const id = b.recheck ?? null
  if (id !== null && (typeof id !== 'string' || !RECHECK_ID.test(id))) return fail(400, 'That’s not a re-check’s id.')
  if (at && id === null) return fail(400, 'Say which re-check this page belongs to.')
  const existing = typeof id === 'string' ? await db.prepare('SELECT action FROM admin_actions WHERE id = ?').bind(id).first<{ action: string }>() : null
  // A later page needs its re-check; a first page may come again (its answer lost) with the same id.
  if (existing ? existing.action !== 'recheck' : at) return fail(404, 'No such re-check.')

  // Through the (fingerprint, run_id) index (migration 0008), so a page reads its own rows only.
  const page = (where: string) =>
    db.prepare(
      `SELECT l.run_id, l.log, l.engine, l.rules, b.player_id, p.name, b.wpm, b.raw_wpm, b.accuracy, b.seconds, b.run_aids,
              b.finished_at, l.fingerprint, v.language, v.name AS snippet, v.length, v.code, v.pairs, v.word_char
       ${KEPT} ${where} ORDER BY l.fingerprint, l.run_id LIMIT ?`,
    )
  const read = skip ? 1 : limit
  const { results: rows } = await (at ? page('WHERE (l.fingerprint, l.run_id) > (?, ?)').bind(at[1], at[2], read) : page('').bind(read)).all<Row>()

  const failed: RecheckFinding[] = []
  const unchecked: RecheckFinding[] = []
  const snippets = snippetSource(assets)
  const counts: Counts = { checked: 0, failed: 0, unchecked: 0, skipped: 0 }
  let spent = 0
  const done: Row[] = []
  for (const row of rows) {
    // Unpacked first, so the page is costed by what it will replay.
    let log: unknown
    try {
      log = skip ? null : await unpackLog(row.log)
    } catch {
      log = undefined
    }
    const cost = LOG_BASE + PER_ENTRY * (Array.isArray(log) ? log.length : 0)
    if (done.length && spent + cost > PAGE_BUDGET) break
    spent += cost
    done.push(row)
    const finding = (reason: string, why: string, rules: RecheckRules | null): RecheckFinding => ({
      runId: row.run_id,
      player: { id: row.player_id, name: row.name },
      language: row.language,
      snippet: row.snippet,
      wpm: row.wpm,
      finishedAt: row.finished_at,
      reason,
      why,
      hasLog: true,
      rules,
    })
    const outcome: Outcome = skip ? { reason: 'too-costly', rules: null } : log === undefined ? { reason: 'unreadable', rules: null } : await recheckOne(row, log, snippets)
    if (outcome.reason === 'passed') counts.checked++
    else if (Object.hasOwn(UNCHECKED, outcome.reason)) {
      unchecked.push(finding(outcome.reason, UNCHECKED[outcome.reason as Unchecked], outcome.rules))
      if (outcome.reason === 'too-costly') counts.skipped++
      else counts.unchecked++
    } else {
      counts.checked++
      failed.push(finding(outcome.reason, REJECTIONS[outcome.reason as keyof typeof REJECTIONS], outcome.rules))
    }
  }

  // Once, on the first page: runs faster than anyone can type, whose logs aren't kept to replay.
  if (!at) failed.push(...(await overCapWithoutLog(db)))
  counts.failed = failed.length

  const last = done.at(-1)
  const more = done.length < rows.length || rows.length === read
  const next = more && last ? `${last.fingerprint}:${last.run_id}` : null
  const recheck = typeof id === 'string' ? id : crypto.randomUUID()
  await record(db, { id: recheck, admin, cursor: typeof cursor === 'string' ? cursor : null, next, now }, counts)
  return { ok: true, recheck, checked: counts.checked, failed, unchecked, next, total: at ? null : await keptLogs(db) }
}

/** 'passed', one of UNCHECKED, or checkRun's Rejection. */
type Outcome = { reason: string; rules: RecheckRules | null }

/** A kept run, its log unpacked, through today's check: 'passed', or why not, and where its rules came from. */
async function recheckOne(row: Row, log: unknown, snippets: ReturnType<typeof snippetSource>): Promise<Outcome> {
  if (!isEngineVersion(row.engine)) return { reason: 'unknown-engine', rules: null }
  if (!/^[01]{3}$/.test(row.run_aids)) return { reason: 'unreadable', rules: null }
  let kept
  try {
    kept = await snippets(row)
  } catch {
    // A snippet file or the index that wouldn't load: this log, not the rest of the page.
    return { reason: 'no-snippet', rules: null }
  }
  if (!kept) return { reason: 'no-rules', rules: null }
  const claim: Claim = { wpm: row.wpm, rawWpm: row.raw_wpm, accuracy: row.accuracy, seconds: row.seconds }
  try {
    // checkRun checks the log's shape and caps its length before replaying it.
    const checked = checkRun(kept.file, aidsOf(row.run_aids), log, claim, row.engine)
    return { reason: checked.ok ? 'passed' : checked.reason, rules: kept.rules }
  } catch {
    // Kept rules of the wrong shape: one run, not the whole page.
    return { reason: 'unreadable', rules: kept.rules }
  }
}

/**
 * The snippet a kept log replays against, with the rules it was checked with
 * and where they came from: the log's own (kept since migration 0007); else
 * the first kept with its snippet version; else, as board replays do, the
 * snippet's file if the game still has it. The last two may not be the rules
 * it was typed with. Whether the language has a completion service (which
 * skips the suggestion shape check) isn't kept, so it comes from today's
 * snippet file, or any of the language's files if the game no longer has
 * this one. A file that won't load rejects.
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
        index ??= assets(`${SNIPPET_DATA_PATH}/index.json`).then((r) => {
          if (!r.ok) throw new Error(`index.json: ${r.status}`)
          return r.json() as Promise<SnippetIndexEntry[]>
        })
        const entry = (await index).find((e) => e.language === language)
        return entry ? ((await fileOf(entry.fingerprint))?.service ?? null) : null
      })()
      services.set(language, found)
    }
    return found
  }
  return async (row: Row): Promise<{ file: SnippetFile; rules: RecheckRules } | null> => {
    const today = await fileOf(row.fingerprint)
    const kept = keptRules(row)
    const rules = kept?.rules ?? today
    const service = today ? today.service : await serviceOf(row.language)
    if (!rules || service === null) return null
    return {
      file: { fingerprint: row.fingerprint, language: row.language, name: row.snippet, length: row.length, code: row.code, pairs: rules.pairs, wordChar: rules.wordChar, service },
      rules: kept?.from ?? 'today',
    }
  }
}

/** The rules kept with the log, else with its snippet version (as runForReplay in boards.ts reads them); null for neither. */
function keptRules(row: Row): { rules: { pairs: CompactPairs; wordChar: string }; from: RecheckRules } | null {
  try {
    if (row.rules !== null) return { rules: JSON.parse(row.rules) as { pairs: CompactPairs; wordChar: string }, from: 'log' }
    if (row.pairs !== null && row.word_char !== null) return { rules: { pairs: JSON.parse(row.pairs) as CompactPairs, wordChar: row.word_char }, from: 'snippet' }
  } catch {
    // Not JSON: as if not kept.
  }
  return null
}

/**
 * Bests over the speed cap with no log kept: no replay can clear them. This
 * reads every row of bests (no index has wpm first), once per re-check, which
 * D1 bills as rows read: a few thousand, against 5 million a day.
 */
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
    rules: null,
  }))
}

/** The logs a re-check goes through: counted with the same joins as its pages, once, on the first page. */
const keptLogs = async (db: Db) => (await db.prepare(`SELECT count(*) AS n ${KEPT}`).first<{ n: number }>())?.n ?? 0

/**
 * The re-check's row in admin_actions: started by its first page, each page's
 * counts added to it. The row keeps where the last counted page stopped
 * (`next`), and a page adds its counts only if it starts there, so a page asked
 * for again (its answer lost on the way) isn't counted twice. A page asked for
 * again with fewer logs ends before the kept `next`; the page after it then
 * starts behind the kept `next` and ends past it, and moves `next` on without
 * counting, so the row always catches up and reaches `done`. (The logs between
 * are counted once, by the earlier page.)
 */
async function record(db: Db, page: { id: string; admin: string; cursor: string | null; next: string | null; now: Date }, counts: Counts) {
  const done = page.next === null
  if (page.cursor === null) {
    const inserted = await db
      .prepare(
        "INSERT INTO admin_actions (id, action, target_player_id, target_run_id, detail, created_at, admin) VALUES (?, 'recheck', NULL, NULL, ?, ?, ?) ON CONFLICT (id) DO NOTHING",
      )
      .bind(page.id, JSON.stringify({ ...counts, done, next: page.next }), page.now.toISOString(), page.admin)
      .run()
    if (inserted.meta.changes) return
  }
  // ?1 the page's cursor (null: a first page again, which never counts twice), ?2 its next.
  await db
    .prepare(
      `UPDATE admin_actions SET detail = CASE
         WHEN ?1 IS NOT NULL AND json_extract(detail, '$.next') IS ?1 THEN json_object(
           'checked', json_extract(detail, '$.checked') + ?3, 'failed', json_extract(detail, '$.failed') + ?4,
           'unchecked', json_extract(detail, '$.unchecked') + ?5, 'skipped', json_extract(detail, '$.skipped') + ?6,
           'done', json(?7), 'next', ?2)
         ELSE json_set(detail, '$.done', json(?7), '$.next', ?2)
       END
       WHERE id = ?8 AND action = 'recheck' AND (
         (?1 IS NOT NULL AND json_extract(detail, '$.next') IS ?1)
         OR (json_extract(detail, '$.next') IS NOT NULL AND coalesce(?1, '') < json_extract(detail, '$.next')
             AND (?2 IS NULL OR ?2 > json_extract(detail, '$.next'))))`,
    )
    .bind(page.cursor, page.next, counts.checked, counts.failed, counts.unchecked, counts.skipped, done ? 'true' : 'false', page.id)
    .run()
}
