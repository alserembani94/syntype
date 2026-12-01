/**
 * Calls to Syntype's own API, in one place: same-origin cookies, JSON both
 * ways, and failures turned into words a player can act on rather than
 * thrown. Every answer the API sends is JSON; anything else (the artifact's
 * page, Cloudflare Access's login page) is a failure with no body.
 *
 * `call` names a route of the API's route map (Routes in apiTypes.ts), so its
 * parameters, body and answer are the ones the Worker's router uses.
 */
import type { Body, ErrorAnswer, Params, Query, Res, RouteKey } from './apiTypes'

export const OFFLINE = 'Couldn’t reach Syntype. Check your connection and try again.'
export const TRY_AGAIN = 'That didn’t work. Please try again.'

/** The error body the API sends with a failure (`reason` on a rejected run). */
type ErrorBody = Partial<ErrorAnswer>

export type Reply<T> =
  | { ok: true; status: number; body: T }
  /** `status` is 0 when the server couldn't be reached; `body` is null when the answer wasn't JSON. */
  | { ok: false; status: number; error: string; body: (Partial<T> & ErrorBody) | null }

/** GET, or POST when there is a body. `fallback` words a failure the server didn't explain. */
async function api<T>(path: string, opts: { body?: unknown; method?: 'GET' | 'POST'; fallback?: string } = {}): Promise<Reply<T>> {
  const post = opts.method === 'POST' || opts.body !== undefined
  let res: Response
  try {
    res = await fetch(path, {
      method: post ? 'POST' : 'GET',
      credentials: 'same-origin',
      headers: post ? { Accept: 'application/json', 'Content-Type': 'application/json' } : { Accept: 'application/json' },
      body: post ? JSON.stringify(opts.body ?? {}) : undefined,
    })
  } catch {
    return { ok: false, status: 0, error: OFFLINE, body: null }
  }
  const json = res.headers.get('Content-Type')?.includes('json')
  const body = json ? ((await res.json().catch(() => null)) as (T & ErrorBody) | null) : null
  if (res.ok && body) return { ok: true, status: res.status, body }
  return { ok: false, status: res.status, error: body?.error ?? opts.fallback ?? TRY_AGAIN, body }
}

/** The options a route takes: its path's parameters, its query and its body, where it has them. */
type CallOptions<K extends RouteKey> = { fallback?: string } & ([Params<K>] extends [never] ? { params?: never } : { params: Params<K> }) &
  ([Query<K>] extends [never] ? { query?: never } : { query?: Partial<Query<K>> }) &
  ([Body<K>] extends [never] ? { body?: never } : { body: Body<K> })

/** A route's path with its parameters filled in, and its query. */
export function routePath(route: RouteKey, params: Record<string, string> = {}, query: Record<string, string | undefined> = {}): string {
  const path = route
    .slice(route.indexOf(' ') + 1)
    .replace(/:(\w+)/g, (_, name: string) => {
      if (params[name] === undefined) throw new Error(`${route}: missing :${name}`)
      return encodeURIComponent(params[name])
    })
  const q = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => e[1] !== undefined))
  return q.size ? `${path}?${q}` : path
}

/** Calls a route of the API (Routes in apiTypes.ts): its answer typed as the route's, failures in words. */
export function call<K extends RouteKey>(route: K, ...[opts]: Partial<CallOptions<K>> extends CallOptions<K> ? [CallOptions<K>?] : [CallOptions<K>]): Promise<Reply<Res<K>>> {
  const o = (opts ?? {}) as { params?: Record<string, string>; query?: Record<string, string | undefined>; body?: unknown; fallback?: string }
  const post = route.startsWith('POST ')
  return api<Res<K>>(routePath(route, o.params, o.query), { method: post ? 'POST' : 'GET', body: post ? (o.body ?? {}) : undefined, fallback: o.fallback })
}
