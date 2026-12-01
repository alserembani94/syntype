/**
 * The edge cache's key for answers that are the same for everyone: boards,
 * language overviews and replays (worker/index.ts). Which routes those are,
 * and what their keys are built from, is the `cache` column of the API's
 * route table (ROUTES in api.ts): only the parameters the route reads, so
 * extra or reordered query strings can't miss the cache and reach the database.
 */
import { BOARD_CACHE_SECONDS } from './boards'
import { matchRoute } from './api'

export function sharedCacheKey(request: Request): string | null {
  if (request.method !== 'GET') return null
  const url = new URL(request.url)
  const found = matchRoute(request.method, url.pathname)
  const query = found?.route.cache?.(url) ?? null
  return query === null ? null : `${url.origin}${url.pathname}${query}`
}

/**
 * A cached answer, ready to send. Cloudflare's zone-wide "Browser Cache TTL"
 * (4 hours by default) rewrites the Cache-Control of answers kept with the
 * Cache API, which would let browsers keep a board, or a removed run, for
 * hours. So the header is set back to what the routes send.
 */
export function fromCache(hit: Response): Response {
  const res = new Response(hit.body, hit)
  res.headers.set('Cache-Control', `public, max-age=${BOARD_CACHE_SECONDS}`)
  return res
}
