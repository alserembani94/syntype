/**
 * The shapes the API sends, shared by the Worker (worker/lib/*), the game
 * (src/lib/account.ts, boards.ts, submit.ts) and the admin page
 * (src/admin/api.ts). Types only. `Routes` maps every route to what it takes
 * and answers: the Worker's router answers through it (worker/lib/api.ts) and
 * the clients call through it (`call` in src/lib/http.ts), so a change on
 * either side that the other doesn't expect fails the type check instead of
 * showing up as a bug.
 */
import type { LogEntry, TypingAids } from './runcore'
import type { CompactPairs } from './snippetfiles'
import type { SnippetLength } from '../languages/types'

export type Provider = 'github' | 'google'

/** The signed-in player, as GET /api/me describes them. */
export interface Player {
  id: string
  provider: Provider
  /** Null until the player confirms a leaderboard name. */
  name: string | null
  suggestedName: string
  hidden: boolean
  /** Hidden from the leaderboards by a moderator. */
  hiddenByModerator: boolean
  /** When the name may change again, if not yet. */
  renameAfter: string | null
}

// ——— Leaderboards ———

export interface BoardRow {
  rank: number
  player: { id: string; name: string }
  wpm: number
  accuracy: number
  /** '110': auto-indent, auto-close, autocomplete (src/lib/aids.ts). */
  aids: string
  finishedAt: string
  runId: string
  /** Its keystrokes are kept, so it can be replayed. */
  hasLog: boolean
}

/** A language's boards: each current snippet's top score, and older versions that have scores. */
export interface LanguageBoards {
  language: string
  snippets: { fingerprint: string; name: string; length: SnippetLength; top: { name: string; wpm: number } | null }[]
  archived: { fingerprint: string; name: string; length: SnippetLength; since: string }[]
}

/** One board: the snippet (with its text, if it's an older version) and its top rows for an aid filter. */
export interface Board {
  snippet: { fingerprint: string; language: string; name: string; length: SnippetLength; current: boolean; code?: string }
  aids: string
  rows: BoardRow[]
}

/** A kept run, for its replay. */
export interface BoardReplay {
  runId: string
  player: { id: string; name: string }
  wpm: number
  accuracy: number
  aids: string
  finishedAt: string
  snippet: {
    fingerprint: string
    language: string
    name: string
    length: SnippetLength
    code: string
    /**
     * The rules the run was checked against, its snippet's auto-close pairs and word characters:
     * kept with its log, or for a log kept before that, the first ones kept with its snippet
     * version. Null when neither has them; its replay uses the language's rules as they are today.
     */
    rules: { pairs: CompactPairs; wordChar: string } | null
  }
  /**
   * The engine version the log was typed with (src/lib/runcore.ts, ENGINE_VERSION). Answers
   * cached at the edge before engine versions lack it: read a missing one as version 1.
   */
  engine: number
  log: LogEntry[]
}

/** A run the server accepted (POST /api/runs). */
export interface SubmittedRun {
  runId: string
  wpm: number
  rawWpm: number
  accuracy: number
  seconds: number
  /** A new best on the snippet's board. */
  best: boolean
  /** A new best for this combination of typing aids. */
  bestForAids: boolean
  /** The player's place on the board (their best, which may be an earlier run). */
  rank: number
}

/** One of a player's leaderboard entries: their overall best on a snippet version. */
export interface Entry {
  runId: string
  fingerprint: string
  language: string
  snippet: string
  length: SnippetLength
  wpm: number
  accuracy: number
  aids: string
  finishedAt: string
  hasLog: boolean
}

// ——— Moderation ———

export const REPORT_REASONS = ['cheating', 'name', 'other'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]

export const PLAYER_ACTIONS = ['rename', 'hide', 'show', 'signout'] as const
export type PlayerAction = (typeof PLAYER_ACTIONS)[number]

export interface AdminPlayer {
  id: string
  provider: Provider
  providerId: string
  name: string | null
  suggestedName: string
  hidden: boolean
  hiddenByModerator: boolean
  createdAt: string
  lastSeenAt: string
  openReports: number
}

/** A reported run as it stands on the boards; null once it's gone (removed, deleted, or replaced by a better run). */
export interface RunInfo {
  language: string
  snippet: string
  wpm: number
  accuracy: number
  aids: string
  finishedAt: string
  hasLog: boolean
}

export interface ReportGroup {
  player: AdminPlayer | null
  run: string | null
  runInfo: RunInfo | null
  count: number
  latest: string
  reports: { id: string; reason: ReportReason; note: string | null; status: string; createdAt: string; reporter: string | null; automatic: boolean }[]
}

export interface AdminAction {
  id: string
  action: string
  player: string | null
  playerName: string | null
  run: string | null
  detail: string | null
  admin: string | null
  createdAt: string
}

/** A kept run the re-check lists (worker/lib/recheck.ts): one that fails today's check, or couldn't be re-checked. */
export interface RecheckFinding {
  runId: string
  player: { id: string; name: string | null }
  language: string
  snippet: string
  wpm: number
  finishedAt: string
  /** checkRun's reason ('too-fast', 'skipped-text' …), or why it couldn't be re-checked ('no-rules' …). */
  reason: string
  /** The reason in words. */
  why: string
  /** False for a best over the speed cap without a kept log (listed on the first page). */
  hasLog: boolean
  /** Where the rules it was replayed with came from; null when it wasn't replayed. */
  rules: RecheckRules | null
}

/**
 * The rules a re-checked log was replayed with: its own ('log', kept since migration 0007), or,
 * for an older log, its snippet version's first ('snippet') or today's snippet file ('today'),
 * which may not be the ones it was typed with.
 */
export type RecheckRules = 'log' | 'snippet' | 'today'

/** One page of a re-check of the kept runs (POST /api/admin/recheck). */
export interface RecheckPage {
  /** The re-check's id (its admin_actions row): send it with every later page. */
  recheck: string
  /** Logs replayed on this page. */
  checked: number
  failed: RecheckFinding[]
  unchecked: RecheckFinding[]
  /** The cursor for the next page; null when this was the last. */
  next: string | null
  /** On the first page, how many logs are kept in all; null on later pages. */
  total: number | null
}

// ——— Requests ———

/** A finished run, as the game submits it (POST /api/runs; worker/lib/runs.ts). */
export interface SubmitBody {
  token: string
  aids: TypingAids
  log: LogEntry[]
  result: { wpm: number; rawWpm: number; accuracy: number; seconds: number }
  turnstile: string
  /**
   * The engine version the run was typed with (src/lib/runcore.ts, ENGINE_VERSION).
   * Pages from before engine versions don't send it; the server reads them as version 1.
   */
  engine: number
}

export interface ReportBody {
  player: string
  run?: string
  reason: ReportReason
  note: string
}

/** Everything the server keeps about a player, as GET /api/me/data downloads it (worker/lib/account.ts, myData). */
export interface AccountData {
  format: 'syntype-account-data'
  version: 1
  exportedAt: string
  player: {
    id: string
    provider: Provider
    providerId: string
    name: string | null
    suggestedName: string
    nameChangedAt: string | null
    hidden: boolean
    hiddenByModerator: boolean
    createdAt: string
    lastSeenAt: string
  }
  bests: Record<string, unknown>[]
  logs: { runId: string; fingerprint: string; createdAt: string; engine: number; log: LogEntry[] }[]
  reportsMade: Record<string, unknown>[]
  reportsAboutYou: Record<string, unknown>[]
  moderatorActions: Record<string, unknown>[]
  withheld: string
}

type MeAnswer = { signedIn: false } | { signedIn: true; player: Player; turnstileSiteKey: string }

// ——— Routes ———

/**
 * Every route of the API (worker/lib/api.ts): `params` in its path, its
 * `query`, the JSON `body` it takes, and the JSON it answers with when it
 * succeeds (`res`). Failures answer `{ error }` with their status (ErrorAnswer).
 * Sign-in's two routes redirect rather than answer, so they have no `res`.
 */
interface Routes {
  /** `migration`: the newest migration file applied to the database (wrangler's d1_migrations), null if none is recorded. */
  'GET /api/health': { res: { ok: true; database: boolean; tables: boolean; migration: string | null } }
  'GET /api/auth/:provider/start': { params: { provider: Provider }; query: { return?: string }; res: never }
  'GET /api/auth/:provider/callback': { params: { provider: Provider }; query: { code?: string; state?: string; error?: string }; res: never }
  'POST /api/auth/signout': { res: { signedIn: false } }
  'GET /api/me': { res: MeAnswer }
  'POST /api/me/name': { body: { name: string }; res: { signedIn: true; player: Player } }
  'POST /api/me/hide': { body: { hidden: boolean }; res: { signedIn: true; player: Player } }
  'GET /api/me/runs': { res: { entries: Entry[] } }
  'POST /api/me/runs/:runId/delete': { params: { runId: string }; body: Record<string, never>; res: { ok: true } }
  'GET /api/me/data': { res: AccountData }
  'POST /api/me/delete': { body: { confirm: string }; res: { deleted: true } }
  'POST /api/me/signout-everywhere': { body: Record<string, never>; res: { signedIn: false } }
  'POST /api/reports': { body: ReportBody; res: { ok: true } }
  'POST /api/runs/start': { body: { fingerprint: string }; res: { token: string } }
  /** A run turned away answers ErrorAnswer with `accepted: false` and its `reason`. */
  'POST /api/runs': { body: SubmitBody; res: { accepted: true } & SubmittedRun }
  'GET /api/boards': { query: { lang: string }; res: LanguageBoards }
  'GET /api/boards/:fingerprint': { params: { fingerprint: string }; query: { aids: string }; res: Board }
  'GET /api/boards/:fingerprint/me': { params: { fingerprint: string }; query: { aids: string }; res: { signedIn: false } | { signedIn: true; row: BoardRow | null } }
  'GET /api/replays/:runId': { params: { runId: string }; res: BoardReplay }

  'GET /api/admin/me': { res: { email: string } }
  'GET /api/admin/players': { query: { q: string }; res: { players: AdminPlayer[] } }
  'GET /api/admin/players/:id/runs': { params: { id: string }; res: { entries: Entry[] } }
  'POST /api/admin/players/:id/:action': { params: { id: string; action: PlayerAction }; body: { name?: string }; res: { ok: true; player: AdminPlayer } }
  'GET /api/admin/reports': { query: { status: 'open' | 'closed' }; res: { groups: ReportGroup[] } }
  'POST /api/admin/reports/close': { body: { player: string; run: string | null; status: 'resolved' | 'dismissed' }; res: { ok: true; closed: number } }
  'GET /api/admin/actions': { query: { before?: string }; res: { actions: AdminAction[] } }
  'GET /api/admin/replays/:runId': { params: { runId: string }; res: BoardReplay }
  'POST /api/admin/runs/:runId/remove': { params: { runId: string }; body: { player: string }; res: { ok: true; removed: number } }
  /** A page of the re-check: no cursor or id for the first page, then the last page's `next` and `recheck`; `skip` passes over the next log unreplayed. */
  'POST /api/admin/recheck': { body: { cursor?: string | null; limit?: number; recheck?: string | null; skip?: boolean }; res: { ok: true } & RecheckPage }
}

export type RouteKey = keyof Routes
/** What a route answers when it succeeds. */
export type Res<K extends RouteKey> = Routes[K]['res']
/** The JSON body a route takes; `never` for a route without one. */
export type Body<K extends RouteKey> = Routes[K] extends { body: infer B } ? B : never
export type Params<K extends RouteKey> = Routes[K] extends { params: infer P } ? P : never
export type Query<K extends RouteKey> = Routes[K] extends { query: infer Q } ? Q : never
/** What every route answers when it fails. */
export interface ErrorAnswer {
  error: string
  /** A run turned away (POST /api/runs): `accepted: false`, and why. */
  accepted?: false
  reason?: string
}
