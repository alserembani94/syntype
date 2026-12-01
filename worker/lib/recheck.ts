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
 * A page's replays stop once their estimated cost passes this: each log costs LOG_BASE plus its
 * gzipped size in bytes. Measured (checkRun with gunzip, warm, on a laptop): the longest
 * snippet's honest log, 6 KB gzipped, 2.7 ms; a short one's, 0.3 KB, 0.5 ms. So about 2 of the
 * longest or 12 short ones, near 5 ms. A page always replays at least one log; one too costly
 * even alone is passed over with `skip`.
 */
const PAGE_BUDGET = 16_000
const LOG_BASE = 1_000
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
  'no-snippet': 'Its snippet’s file couldn’t be read just now. Re-check again later.',
  'too-costly': 'Passed over: replaying it took longer than a request may. Watch the replay.',
} as const
type Unchecked = keyof typeof UNCHECKED

interface Row {
  run_id: string
  log: ArrayBuffer
  /** The gzipped log's size, for the page's cost. */
  bytes: number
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

const KEPT = `FROM logs l
       -- A kept log belongs to its player's overall ('any') best on that snippet: the claim it's checked against.
       JOIN bests b ON b.player_id = l.player_id AND b.fingerprint = l.fingerprint AND b.aids = 'any' AND b.run_id = l.run_id
       JOIN players p ON p.id = b.player_id
       JOIN snippet_versions v ON v.fingerprint = l.fingerprint`

/**
 * One page of the re-check. The body: `cursor` (null or left out for the first
 * page; then the `next` the last page gave), `recheck` (the first page's id, on
 * every later page), `limit` (logs, at most RECHECK_MAX), and `skip`: list the
 * next log as too costly, without replaying it (when even a page of one fails).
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
  if (at && (typeof id !== 'string' || !RECHECK_ID.test(id))) return fail(400, 'Say which re-check this page belongs to.')
  if (!at && id !== null) return fail(400, 'A re-check starts without one.')
  if (typeof id === 'string' && !(await db.prepare("SELECT 1 AS found FROM admin_actions WHERE id = ? AND action = 'recheck'").bind(id).first())) {
    return fail(404, 'No such re-check.')
  }

  // Through the (fingerprint, run_id) index (migration 0008), so a page reads its own rows only.
  const page = (where: string) =>
    db.prepare(
      `SELECT l.run_id, l.log, length(l.log) AS bytes, l.engine, l.rules, b.player_id, p.name, b.wpm, b.raw_wpm, b.accuracy, b.seconds, b.run_aids,
              b.finished_at, l.fingerprint, v.language, v.name AS snippet, v.length, v.code, v.pairs, v.word_char
       ${KEPT} ${where} ORDER BY l.fingerprint, l.run_id LIMIT ?`,
    )
  const read = skip ? 1 : limit
  const { results: rows } = await (at ? page('WHERE (l.fingerprint, l.run_id) > (?, ?)').bind(at[1], at[2], read) : page('').bind(read)).all<Row>()

  const failed: RecheckFinding[] = []
  const unchecked: RecheckFinding[] = []
  const snippets = snippetSource(assets)
  let checked = 0
  let spent = 0
  const done: Row[] = []
  for (const row of rows) {
    const cost = LOG_BASE + row.bytes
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
    const outcome = skip ? { reason: 'too-costly', rules: null } : await recheckOne(row, snippets)
    if (outcome.reason === 'passed') checked++
    else if (Object.hasOwn(UNCHECKED, outcome.reason)) unchecked.push(finding(outcome.reason, UNCHECKED[outcome.reason as Unchecked], outcome.rules))
    else {
      checked++
      failed.push(finding(outcome.reason, REJECTIONS[outcome.reason as keyof typeof REJECTIONS], outcome.rules))
    }
  }

  // Once, on the first page: runs faster than anyone can type, whose logs aren't kept to replay.
  if (!at) failed.push(...(await overCapWithoutLog(db)))

  const last = done.at(-1)
  const more = done.length < rows.length || rows.length === read
  const next = more && last ? `${last.fingerprint}:${last.run_id}` : null
  const recheck = typeof id === 'string' ? id : crypto.randomUUID()
  await record(db, { id: recheck, admin, cursor: typeof cursor === 'string' ? cursor : null, next, now }, { checked, failed: failed.length, unchecked: unchecked.length })
  return { ok: true, recheck, checked, failed, unchecked, next, total: at ? null : await keptLogs(db) }
}

/** 'passed', one of UNCHECKED, or checkRun's Rejection. */
type Outcome = { reason: string; rules: RecheckRules | null }

/** A kept run through today's check: 'passed', or why not, and where its rules came from. */
async function recheckOne(row: Row, snippets: ReturnType<typeof snippetSource>): Promise<Outcome> {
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
    const checked = checkRun(kept.file, aidsOf(row.run_aids), await unpackLog(row.log), claim, row.engine)
    return { reason: checked.ok ? 'passed' : checked.reason, rules: kept.rules }
  } catch {
    // Not gzip or not JSON, or kept rules of the wrong shape: one run, not the whole page.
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
 * The re-check's row in admin_actions: started on the first page, each page's
 * counts added to it. The row keeps where the last counted page stopped
 * (`next`), and a page adds its counts only if it starts there: a page asked
 * for again (its answer lost on the way) isn't counted twice.
 */
function record(db: Db, page: { id: string; admin: string; cursor: string | null; next: string | null; now: Date }, counts: Counts) {
  const done = page.next === null
  if (page.cursor === null) {
    return db
      .prepare("INSERT INTO admin_actions (id, action, target_player_id, target_run_id, detail, created_at, admin) VALUES (?, 'recheck', NULL, NULL, ?, ?, ?)")
      .bind(page.id, JSON.stringify({ ...counts, done, next: page.next }), page.now.toISOString(), page.admin)
      .run()
  }
  return db
    .prepare(
      `UPDATE admin_actions SET detail = json_object(
         'checked', json_extract(detail, '$.checked') + ?, 'failed', json_extract(detail, '$.failed') + ?,
         'unchecked', json_extract(detail, '$.unchecked') + ?, 'done', json(?), 'next', ?)
       WHERE id = ? AND action = 'recheck' AND json_extract(detail, '$.next') IS ?`,
    )
    .bind(counts.checked, counts.failed, counts.unchecked, done ? 'true' : 'false', page.next, page.id, page.cursor)
    .run()
}
