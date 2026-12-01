/**
 * The leaderboard API (docs/leaderboard.md). Plain functions of a Request,
 * so they run the same in the Worker and in tests.
 *
 * Every route is a row of ROUTES below: its method and path (a key of the
 * route map, Routes in src/lib/apiTypes.ts, which types what it takes and
 * answers), who may call it, and whether the edge caches its answer. The
 * router does the checks the `auth` column names, in the order the routes
 * always had them:
 *
 *   public   anyone. A POST must come from the site's own pages (Origin).
 *   player   a signed-in player: Origin first for a POST, then the session
 *            (401 when signed out).
 *   admin    Cloudflare Access's signed token (accessEmail, access.ts; 403
 *            without it), then Origin for a POST. Any other /api/admin/* path
 *            is checked the same way before its 404.
 *
 * A route with `cache` answers the same for everyone: its 200s are sent as
 * public for BOARD_CACHE_SECONDS, and worker/index.ts keeps them in the edge
 * cache under the key cachekey.ts derives from `cache`.
 */
import type { Db } from './db'
import { cookie, readCookies } from './cookies'
import { randomToken, sha256, sign, verify } from './crypto'
import { authorizeUrl, exchange, PROVIDERS, SignInError, type OAuthConfig, type Provider } from './oauth'
import { accessEmail, type AccessConfig } from './access'
import { actionLog, actOnPlayer, closeReports, findPlayers, PLAYER_ACTIONS, removeRun, report, reportQueue, type PlayerAction } from './moderation'
import { board, BOARD_CACHE_SECONDS, languageBoards, myPlace, runForReplay, validAids } from './boards'
import { deleteAccount, deleteMyRun, myData, myEntries, setHidden, type RateLimiter } from './account'
import { readJson } from './body'
import { MAX_BODY, rejectionMessage, startRun, submitRun, type Assets } from './runs'
import { unpackLog } from './logs'
import { recheckPage } from './recheck'
import type { Result } from './result'
import { getPlayer, playerFor, publicPlayer, setName, touch, type PlayerRow } from './players'
import type { BoardReplay, ErrorAnswer, Params, Res, RouteKey } from '../../src/lib/apiTypes'

export interface ApiConfig extends OAuthConfig, AccessConfig {
  SITE_URL: string
  SESSION_SECRET: string
  TURNSTILE_SITE_KEY: string
  TURNSTILE_SECRET_KEY: string
}

export interface Deps {
  db: Db
  config: ApiConfig
  fetch: (input: string, init?: RequestInit) => Promise<Response>
  /** The site's static files (for the snippet data files). */
  assets: Assets
  /** Cloudflare Rate Limiting bindings, where configured (wrangler.jsonc "ratelimits"). */
  limits?: { hide?: RateLimiter }
  now?: () => Date
}

export const SESSION_COOKIE = 'syntype_session'
export const SIGNIN_COOKIE = 'syntype_signin'
/** Signed in for 30 days from the last sign-in. */
const SESSION_DAYS = 30
const SIGNIN_MINUTES = 10

/** Development servers allowed alongside the site itself: local, on any port (the visual checks' VISUAL_PORT). */
const DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1):\d{1,5}$/

/**
 * The origin to build links on: this request's, if it's the site or a local
 * development server, otherwise the site's. Sign-in never redirects anywhere else.
 */
export function originOf(request: Request, config: ApiConfig): string {
  const origin = new URL(request.url).origin
  return origin === config.SITE_URL || DEV_ORIGIN.test(origin) ? origin : config.SITE_URL
}

/** A path on this site to go back to after signing in; anything else becomes "/". */
export function safeReturn(path: string | null): string {
  return path && /^\/(?!\/)[^\\\s]*$/.test(path) ? path : '/'
}

/** Any JSON answer. Routes answer through their context's typed `reply`; this is for the router's own failures. */
const json = (body: unknown, status = 200, headers: HeadersInit = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

const failure = (status: number, error: string) => json({ error } satisfies ErrorAnswer, status)

const redirect = (to: string, cookies: string[] = []) => {
  const headers = new Headers({ Location: to, 'Cache-Control': 'no-store' })
  for (const c of cookies) headers.append('Set-Cookie', c)
  return new Response(null, { status: 302, headers })
}

/**
 * Every signed token says what it is (`k`), and each check requires its own
 * kind, so a token of one kind can never pass as another, though all are
 * signed with the same secret: 'session' (the cookie), 'signin' (a sign-in in
 * progress) and 'run' (runs.ts).
 */
interface Session {
  k: 'session'
  p: string
  v: number
  exp: number
}

interface PendingSignIn {
  k: 'signin'
  s: string
  cv: string
  pr: string
  r: string
  exp: number
}

/** The signed-in player, if the session cookie is genuine and still current. */
async function signedIn(request: Request, deps: Deps): Promise<PlayerRow | null> {
  const token = readCookies(request.headers.get('Cookie'))[SESSION_COOKIE]
  const session = await verify<Session>(deps.config.SESSION_SECRET, token, (deps.now?.() ?? new Date()).getTime())
  if (!session || session.k !== 'session' || typeof session.p !== 'string') return null
  const player = await getPlayer(deps.db, session.p)
  // A deleted player, or one signed out everywhere since, no longer counts.
  return player && player.session_version === session.v ? player : null
}

/**
 * Requests that change something must come from the site's own pages: the
 * browser always sends Origin on a POST, and other sites can't fake it.
 */
function fromOurPages(request: Request, config: ApiConfig): boolean {
  return request.headers.get('Origin') === originOf(request, config)
}

/** A kept run with its keystrokes unpacked, for a replay. */
async function replayOf(db: Db, runId: string, admin: boolean): Promise<BoardReplay | null> {
  const run = await runForReplay(db, runId, { admin })
  return run && { ...run, log: await unpackLog(run.log) }
}

/** A migration file's name (migrations/), and nothing else: all /api/health may show. */
const MIGRATION_FILE = /^\d{4}_[a-z0-9_-]{1,60}\.sql$/

/**
 * The newest migration applied to the database, from the table that
 * `wrangler d1 migrations apply` keeps (d1_migrations); null if none is
 * recorded or the table is missing. A handful of rows, so as cheap as the
 * table check beside it. Public, so only a name shaped like a migration file.
 */
async function latestMigration(db: Db): Promise<string | null> {
  try {
    const row = await db.prepare('SELECT max(name) AS name FROM d1_migrations').first<{ name: string | null }>()
    return typeof row?.name === 'string' && MIGRATION_FILE.test(row.name) ? row.name : null
  } catch {
    return null
  }
}

// ——— The router ———

type Auth = 'public' | 'player' | 'admin'

/** What a route's handler gets. */
interface Context<K extends RouteKey> {
  request: Request
  url: URL
  deps: Deps
  db: Db
  config: ApiConfig
  now: Date
  secure: boolean
  /** The path's parameters, decoded. */
  params: [Params<K>] extends [never] ? Record<string, never> : Params<K>
  /** A POST's JSON body (null if missing or not JSON); a GET's or a `rawBody` route's is null. */
  body: unknown
  /** The route's answer, typed by the route map; sent public and cacheable when the route has `cache` and it's a 200. */
  reply(body: Res<K>, status?: number, headers?: HeadersInit): Response
  /** A failure, as `{ error }`. */
  fail(status: number, error: string): Response
  /** A Result as a response: `ok` builds the answer when it succeeded (by default, the result itself). */
  result<T>(r: Result<T>, ok?: (r: { ok: true } & T) => Response | Promise<Response>): Response | Promise<Response>
  /** The signed-in player, if any (a public route that answers both ways). */
  signedIn(): Promise<PlayerRow | null>
}

/** Who the router let through: the player for a player route, the admin's email for an admin route. */
type Who<A extends Auth> = A extends 'player' ? { player: PlayerRow } : A extends 'admin' ? { email: string } : unknown

interface RouteSpec<K extends RouteKey, A extends Auth> {
  auth: A
  /** A RegExp source for each path parameter that isn't the default `[\w-]{1,64}`. */
  params?: { [P in keyof Params<K>]?: string }
  /**
   * The edge cache's key for this route, after its path: built only from the
   * parameters the route reads, so extra or reordered query strings can't miss
   * the cache and reach the database. Null: this request isn't cached.
   */
  cache?: (url: URL) => string | null
  /** What a signed-out request to a player route is told (401). */
  signIn?: string
  /** The handler reads the body itself (its own size limit), or needs none. */
  rawBody?: boolean
  handle(ctx: Context<K> & Who<A>): Response | Promise<Response>
}

export interface Route {
  key: RouteKey
  method: 'GET' | 'POST'
  /** The path with `:name` for each parameter, as in the key. */
  path: string
  pattern: RegExp
  auth: Auth
  cache?: (url: URL) => string | null
  signIn?: string
  rawBody?: boolean
  handle(ctx: Context<RouteKey> & { player?: PlayerRow; email?: string }): Response | Promise<Response>
}

const DEFAULT_PARAM = '[\\w-]{1,64}'

function route<K extends RouteKey, A extends Auth>(key: K, spec: RouteSpec<K, A>): Route {
  const [method, path] = key.split(' ') as ['GET' | 'POST', string]
  const sources = (spec.params ?? {}) as Record<string, string | undefined>
  const pattern = new RegExp(`^${path.replace(/:(\w+)/g, (_, name: string) => `(?<${name}>${sources[name] ?? DEFAULT_PARAM})`)}$`)
  return { ...spec, key, method, path, pattern, handle: spec.handle as unknown as Route['handle'] }
}

/** Boards and replays are the same for everyone (cached at the edge for BOARD_CACHE_SECONDS). */
const LANGUAGE = /^[a-z0-9-]{1,40}$/

export const ROUTES: Route[] = [
  route('GET /api/health', {
    auth: 'public',
    async handle(ctx) {
      // Up, with its tables, and the newest migration applied (npm run check:live compares it with migrations/).
      // Not cached: a check right after a deploy must see the migration it just applied.
      const [row, migration] = await Promise.all([
        ctx.db.prepare("SELECT count(*) AS tables FROM sqlite_master WHERE type = 'table' AND name IN ('players', 'bests', 'logs', 'reports')").first<{ tables: number }>(),
        latestMigration(ctx.db),
      ])
      return ctx.reply({ ok: true, database: row !== null, tables: row?.tables === 4, migration })
    },
  }),

  // ——— Signing in (oauth.ts) ———

  route('GET /api/auth/:provider/start', {
    auth: 'public',
    params: { provider: 'github|google' },
    async handle({ params, request, url, config, now, secure }) {
      const provider = params.provider
      if (!PROVIDERS.includes(provider)) return failure(404, 'Unknown sign-in provider.')
      const state = randomToken()
      const verifier = randomToken(48)
      const pending = await sign(config.SESSION_SECRET, {
        k: 'signin',
        s: state,
        cv: verifier,
        pr: provider,
        r: safeReturn(url.searchParams.get('return')),
        exp: now.getTime() + SIGNIN_MINUTES * 60_000,
      } satisfies PendingSignIn)
      return redirect(authorizeUrl(provider, config, originOf(request, config), state, await sha256(verifier)), [
        cookie(SIGNIN_COOKIE, pending, { maxAge: SIGNIN_MINUTES * 60, secure, path: '/api/auth' }),
      ])
    },
  }),

  route('GET /api/auth/:provider/callback', {
    auth: 'public',
    params: { provider: 'github|google' },
    async handle({ params, request, url, config, db, deps, now, secure }) {
      const provider: Provider = params.provider
      if (!PROVIDERS.includes(provider)) return failure(404, 'Unknown sign-in provider.')
      // Check it answers the sign-in this browser started.
      const signin = await verify<PendingSignIn>(config.SESSION_SECRET, readCookies(request.headers.get('Cookie'))[SIGNIN_COOKIE], now.getTime())
      const pending = signin?.k === 'signin' ? signin : null
      const clearPending = cookie(SIGNIN_COOKIE, '', { maxAge: 0, secure, path: '/api/auth' })
      const back = (r: string, error?: string) => redirect(error ? `${r}${r.includes('?') ? '&' : '?'}signin=${encodeURIComponent(error)}` : r, [clearPending])
      if (url.searchParams.get('error')) return back(pending?.r ?? '/', 'cancelled')
      const code = url.searchParams.get('code')
      if (!pending || pending.pr !== provider || !code || url.searchParams.get('state') !== pending.s) return back(pending?.r ?? '/', 'expired')
      try {
        const profile = await exchange(provider, config, originOf(request, config), code, pending.cv, deps.fetch, now.getTime())
        const player = await playerFor(db, provider, profile, now)
        await touch(db, player, now)
        const session = await sign(config.SESSION_SECRET, {
          k: 'session',
          p: player.id,
          v: player.session_version,
          exp: now.getTime() + SESSION_DAYS * 86_400_000,
        } satisfies Session)
        return redirect(pending.r, [clearPending, cookie(SESSION_COOKIE, session, { maxAge: SESSION_DAYS * 86_400, secure })])
      } catch (err) {
        console.warn('Sign-in failed:', err instanceof Error ? err.message : err)
        return back(pending.r, err instanceof SignInError ? 'refused' : 'failed')
      }
    },
  }),

  route('POST /api/auth/signout', {
    auth: 'public',
    rawBody: true,
    handle: (ctx) => ctx.reply({ signedIn: false }, 200, { 'Set-Cookie': cookie(SESSION_COOKIE, '', { maxAge: 0, secure: ctx.secure }) }),
  }),

  // ——— The player (players.ts) and their own data (account.ts) ———

  route('GET /api/me', {
    auth: 'public',
    async handle(ctx) {
      const player = await ctx.signedIn()
      if (!player) return ctx.reply({ signedIn: false })
      await touch(ctx.db, player, ctx.now)
      return ctx.reply({ signedIn: true, player: publicPlayer(player), turnstileSiteKey: ctx.config.TURNSTILE_SITE_KEY })
    },
  }),

  route('POST /api/me/name', {
    auth: 'player',
    async handle(ctx) {
      const result = await setName(ctx.db, ctx.player, (ctx.body as { name?: unknown } | null)?.name, ctx.now)
      return ctx.result(result, (r) => ctx.reply({ signedIn: true, player: publicPlayer(r.player) }))
    },
  }),

  route('POST /api/me/hide', {
    auth: 'player',
    async handle(ctx) {
      const r = await setHidden(ctx.db, ctx.player, (ctx.body as { hidden?: unknown } | null)?.hidden, ctx.deps.limits?.hide)
      return ctx.result(r, async () => ctx.reply({ signedIn: true, player: publicPlayer((await getPlayer(ctx.db, ctx.player.id))!) }))
    },
  }),

  route('GET /api/me/runs', {
    auth: 'player',
    handle: async (ctx) => ctx.reply({ entries: await myEntries(ctx.db, ctx.player) }),
  }),

  route('POST /api/me/runs/:runId/delete', {
    auth: 'player',
    handle: async (ctx) => ctx.result(await deleteMyRun(ctx.db, ctx.player, ctx.params.runId), () => ctx.reply({ ok: true })),
  }),

  route('GET /api/me/data', {
    auth: 'player',
    handle: async (ctx) => ctx.reply(await myData(ctx.db, ctx.player, ctx.now), 200, { 'Content-Disposition': 'attachment; filename="syntype-account-data.json"' }),
  }),

  route('POST /api/me/delete', {
    auth: 'player',
    handle: async (ctx) =>
      ctx.result(await deleteAccount(ctx.db, ctx.player, ctx.body), () =>
        ctx.reply({ deleted: true }, 200, { 'Set-Cookie': cookie(SESSION_COOKIE, '', { maxAge: 0, secure: ctx.secure }) }),
      ),
  }),

  route('POST /api/me/signout-everywhere', {
    auth: 'player',
    async handle(ctx) {
      // Every session this player has, on every device, stops working (sessions carry the version they were made with).
      await ctx.db.prepare('UPDATE players SET session_version = session_version + 1 WHERE id = ?').bind(ctx.player.id).run()
      return ctx.reply({ signedIn: false }, 200, { 'Set-Cookie': cookie(SESSION_COOKIE, '', { maxAge: 0, secure: ctx.secure }) })
    },
  }),

  // ——— Reports (moderation.ts) and runs (runs.ts) ———

  route('POST /api/reports', {
    auth: 'player',
    signIn: 'Sign in to report.',
    handle: async (ctx) => ctx.result(await report(ctx.db, ctx.player, ctx.body, ctx.now), () => ctx.reply({ ok: true }, 201)),
  }),

  route('POST /api/runs/start', {
    auth: 'player',
    signIn: 'Sign in to submit runs.',
    async handle(ctx) {
      if (!ctx.player.name) return ctx.fail(403, 'Choose your leaderboard name first.')
      return ctx.result(await startRun(ctx.config, ctx.deps.assets, ctx.player, ctx.body, ctx.now), (r) => ctx.reply({ token: r.token }))
    },
  }),

  route('POST /api/runs', {
    auth: 'player',
    signIn: 'Sign in to submit runs.',
    // A run's log is larger than other bodies, and too large is a rejection of the run.
    rawBody: true,
    async handle(ctx) {
      const read = await readJson(ctx.request, MAX_BODY)
      if (!read.ok)
        return read.status === 413 ? json({ accepted: false, reason: 'too-long', error: rejectionMessage('too-long') } satisfies ErrorAnswer, 413) : ctx.fail(400, 'Send JSON.')
      const { db, config, deps } = ctx
      const result = await submitRun({ db, config, assets: deps.assets, fetch: deps.fetch, ip: ctx.request.headers.get('CF-Connecting-IP') }, ctx.player, read.value, ctx.now)
      return result.ok ? ctx.reply({ accepted: true, ...result.run }) : json({ accepted: false, reason: result.reason, error: result.error } satisfies ErrorAnswer, result.status)
    },
  }),

  // ——— Boards and replays (boards.ts), the same for everyone ———

  route('GET /api/boards', {
    auth: 'public',
    cache: (url) => {
      const lang = url.searchParams.get('lang') ?? ''
      return LANGUAGE.test(lang) ? `?lang=${lang}` : null
    },
    async handle(ctx) {
      const language = ctx.url.searchParams.get('lang') ?? ''
      if (!LANGUAGE.test(language)) return ctx.fail(400, 'Which language?')
      return ctx.reply(await languageBoards(ctx.db, ctx.deps.assets, language, ctx.now.getTime()))
    },
  }),

  route('GET /api/boards/:fingerprint', {
    auth: 'public',
    params: { fingerprint: '[0-9a-f]{64}' },
    cache: (url) => `?aids=${validAids(url.searchParams.get('aids'))}`,
    async handle(ctx) {
      const b = await board(ctx.db, ctx.deps.assets, ctx.params.fingerprint, validAids(ctx.url.searchParams.get('aids')), ctx.now.getTime())
      return b ? ctx.reply(b) : ctx.fail(404, 'No such board.')
    },
  }),

  route('GET /api/boards/:fingerprint/me', {
    auth: 'public',
    params: { fingerprint: '[0-9a-f]{64}' },
    async handle(ctx) {
      const player = await ctx.signedIn()
      if (!player) return ctx.reply({ signedIn: false })
      return ctx.reply({ signedIn: true, row: await myPlace(ctx.db, player.id, ctx.params.fingerprint, validAids(ctx.url.searchParams.get('aids'))) })
    },
  }),

  route('GET /api/replays/:runId', {
    auth: 'public',
    cache: () => '',
    async handle(ctx) {
      const run = await replayOf(ctx.db, ctx.params.runId, false)
      return run ? ctx.reply(run) : ctx.fail(404, 'That run can’t be replayed.')
    },
  }),

  // ——— The admin page (moderation.ts), behind Cloudflare Access ———

  route('GET /api/admin/me', { auth: 'admin', handle: (ctx) => ctx.reply({ email: ctx.email }) }),

  route('GET /api/admin/players', {
    auth: 'admin',
    handle: async (ctx) => ctx.reply({ players: await findPlayers(ctx.db, ctx.url.searchParams.get('q')) }),
  }),

  route('GET /api/admin/players/:id/runs', {
    auth: 'admin',
    params: { id: '[^/]+' },
    handle: async (ctx) => ctx.reply({ entries: await myEntries(ctx.db, { id: ctx.params.id }) }),
  }),

  route('POST /api/admin/players/:id/:action', {
    auth: 'admin',
    params: { id: '[^/]+', action: '[a-z]+' },
    async handle(ctx) {
      const action = ctx.params.action
      if (!PLAYER_ACTIONS.includes(action as PlayerAction)) return ctx.fail(404, 'Not found')
      return ctx.result(await actOnPlayer(ctx.db, ctx.email, ctx.params.id, action, ctx.body, ctx.now), (r) => ctx.reply(r))
    },
  }),

  route('GET /api/admin/reports', {
    auth: 'admin',
    handle: async (ctx) => ctx.reply({ groups: await reportQueue(ctx.db, ctx.url.searchParams.get('status') === 'closed' ? 'closed' : 'open') }),
  }),

  route('POST /api/admin/reports/close', {
    auth: 'admin',
    handle: async (ctx) => ctx.result(await closeReports(ctx.db, ctx.email, ctx.body, ctx.now), (r) => ctx.reply(r)),
  }),

  route('GET /api/admin/actions', {
    auth: 'admin',
    handle: async (ctx) => ctx.reply({ actions: await actionLog(ctx.db, ctx.url.searchParams.get('before')) }),
  }),

  route('GET /api/admin/replays/:runId', {
    auth: 'admin',
    async handle(ctx) {
      const run = await replayOf(ctx.db, ctx.params.runId, true)
      return run ? ctx.reply(run) : ctx.fail(404, 'That run’s keystrokes aren’t kept.')
    },
  }),

  route('POST /api/admin/runs/:runId/remove', {
    auth: 'admin',
    handle: async (ctx) => ctx.result(await removeRun(ctx.db, ctx.email, ctx.params.runId, ctx.body, ctx.now), (r) => ctx.reply(r)),
  }),

  // Re-checks kept runs with today's checkRun, a page at a time (recheck.ts). Reports only; changes no run.
  route('POST /api/admin/recheck', {
    auth: 'admin',
    handle: async (ctx) => ctx.result(await recheckPage(ctx.db, ctx.deps.assets, ctx.email, ctx.body, ctx.now), (r) => ctx.reply(r)),
  }),
]

/** The route a request is for, with its path's parameters (decoded); null for none, or for a parameter that isn't valid encoding. */
export function matchRoute(method: string, pathname: string): { route: Route; params: Record<string, string> } | null {
  for (const r of ROUTES) {
    if (r.method !== method) continue
    const m = r.pattern.exec(pathname)
    if (!m) continue
    try {
      const params = Object.fromEntries(Object.entries(m.groups ?? {}).map(([k, v]) => [k, decodeURIComponent(v)]))
      return { route: r, params }
    } catch {
      return null
    }
  }
  return null
}

const ADMIN_ONLY = 'Admins only. Sign in through Cloudflare Access.'
const NOT_ALLOWED = 'Not allowed from here.'

export async function handle(request: Request, deps: Deps): Promise<Response> {
  const url = new URL(request.url)
  const { config } = deps
  const now = deps.now?.() ?? new Date()
  const method = request.method
  const found = matchRoute(method, url.pathname)

  if (!found) {
    // Nothing under /api/admin/ is told apart from the rest without Access.
    if (url.pathname.startsWith('/api/admin/') && !(await accessEmail(request, config, deps.fetch, now.getTime()))) return failure(403, ADMIN_ONLY)
    return failure(404, 'Not found')
  }
  const { route: r, params } = found
  const post = r.method === 'POST'

  // Who may call it, in the order these checks have always run.
  let player: PlayerRow | undefined
  let email: string | undefined
  if (r.auth === 'admin') {
    email = (await accessEmail(request, config, deps.fetch, now.getTime())) ?? undefined
    if (!email) return failure(403, ADMIN_ONLY)
    if (post && !fromOurPages(request, config)) return failure(403, NOT_ALLOWED)
  } else {
    if (post && !fromOurPages(request, config)) return failure(403, NOT_ALLOWED)
    if (r.auth === 'player') {
      player = (await signedIn(request, deps)) ?? undefined
      if (!player) return failure(401, r.signIn ?? 'Sign in first.')
    }
  }

  // A POST's JSON body, capped (body.ts). Too large is a 413 for players; missing or not JSON is null, which each route answers itself.
  let body: unknown = null
  if (post && !r.rawBody) {
    const read = await readJson(request)
    if (read.ok) body = read.value
    else if (read.status === 413 && r.auth !== 'admin') return failure(413, 'That request is too large.')
  }

  const shared = { 'Cache-Control': `public, max-age=${BOARD_CACHE_SECONDS}` }
  const ctx: Context<RouteKey> & { player?: PlayerRow; email?: string } = {
    request,
    url,
    deps,
    db: deps.db,
    config,
    now,
    secure: url.protocol === 'https:',
    params: params as Context<RouteKey>['params'],
    body,
    player,
    email,
    reply: (b, status = 200, headers = {}) => json(b, status, r.cache && status === 200 ? { ...headers, ...shared } : headers),
    fail: failure,
    result: (res, ok = (x) => json(x)) => (res.ok ? ok(res) : failure(res.status, res.error)),
    signedIn: () => (player ? Promise.resolve(player) : signedIn(request, deps)),
  }
  return r.handle(ctx)
}
