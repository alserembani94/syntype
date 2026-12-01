/**
 * The route table's access rules, for every route at once (api.ts, ROUTES):
 * an admin route answers 403 without Cloudflare Access, a player route 401
 * when signed out, before either reaches the database. A new route is held
 * to its `auth` column by being in the table.
 */
import { describe, expect, it } from 'vitest'
import { handle, ROUTES, type ApiConfig, type Deps, type Route } from './api'

const SITE = 'https://syntype.vercel.my'
const config: ApiConfig = {
  SITE_URL: SITE,
  GITHUB_CLIENT_ID: 'gh',
  GITHUB_CLIENT_SECRET: 'gh-secret',
  GOOGLE_CLIENT_ID: 'google',
  GOOGLE_CLIENT_SECRET: 'google-secret',
  SESSION_SECRET: 'routes-test-secret',
  ACCESS_TEAM_DOMAIN: 'https://syntype-test.cloudflareaccess.com',
  ACCESS_AUD: 'routes-test-aud',
  TURNSTILE_SITE_KEY: 'site',
  TURNSTILE_SECRET_KEY: 'secret',
}

/** A database that fails the test if anything reaches it. */
const untouchable = {
  prepare: () => {
    throw new Error('reached the database')
  },
  batch: () => Promise.reject(new Error('reached the database')),
} as unknown as Deps['db']

const deps: Deps = {
  db: untouchable,
  config,
  fetch: async () => new Response('unexpected', { status: 500 }),
  assets: async () => new Response('Not found', { status: 404 }),
}

/** A value for each kind of path parameter that the route's pattern accepts. */
const SAMPLES: Record<string, string> = { fingerprint: 'a'.repeat(64), provider: 'github', action: 'hide' }
const samplePath = (r: Route) => r.path.replace(/:(\w+)/g, (_, name: string) => SAMPLES[name] ?? 'sample-1')

/** The request as the site's own pages send it (Origin and a JSON body on a POST), with no session and no Access token. */
const anonymous = (r: Route, headers: Record<string, string> = {}) =>
  handle(
    new Request(`${SITE}${samplePath(r)}`, {
      method: r.method,
      headers: r.method === 'POST' ? { Origin: SITE, 'Content-Type': 'application/json', ...headers } : headers,
      body: r.method === 'POST' ? '{}' : undefined,
    }),
    deps,
  )

const byAuth = (auth: Route['auth']) => ROUTES.filter((r) => r.auth === auth).map((r) => [r.key, r] as const)

describe('the route table', () => {
  it('has one row per route, and each sample path matches its own pattern', () => {
    expect(new Set(ROUTES.map((r) => r.key)).size).toBe(ROUTES.length)
    for (const r of ROUTES) expect(r.pattern.test(samplePath(r)), r.key).toBe(true)
  })

  it('puts every /api/admin route behind Access, and nothing else', () => {
    for (const r of ROUTES) expect(r.auth === 'admin', r.key).toBe(r.path.startsWith('/api/admin/'))
  })

  it('caches only public GETs', () => {
    for (const r of ROUTES.filter((x) => x.cache)) expect([r.auth, r.method], r.key).toEqual(['public', 'GET'])
  })
})

describe('without Cloudflare Access, every admin route is 403', () => {
  it.each(byAuth('admin'))('%s', async (_, r) => {
    const res = await anonymous(r)
    expect(res.status).toBe(403)
    expect(((await res.json()) as { error: string }).error).toMatch(/Admins only/)
    // A forged token is no better.
    expect((await anonymous(r, { 'Cf-Access-Jwt-Assertion': 'e30.e30.sig' })).status).toBe(403)
  })

  it('and so is any other /api/admin path, before its 404', async () => {
    expect((await handle(new Request(`${SITE}/api/admin/nothing-here`), deps)).status).toBe(403)
  })

  it('Access is checked before Origin: a POST from another site without Access is told "Admins only"', async () => {
    const posts = ROUTES.filter((r) => r.auth === 'admin' && r.method === 'POST').map((r) => samplePath(r))
    for (const path of [...posts, '/api/admin/nothing-here']) {
      const res = await handle(new Request(`${SITE}${path}`, { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' }, body: '{}' }), deps)
      expect(res.status, path).toBe(403)
      expect(((await res.json()) as { error: string }).error, path).toMatch(/Admins only/)
    }
  })
})

describe('signed out, every player route is 401', () => {
  it.each(byAuth('player'))('%s', async (_, r) => {
    expect((await anonymous(r)).status).toBe(401)
    // A session cookie that isn't genuine is signed out too.
    expect((await anonymous(r, { Cookie: 'syntype_session=forged.token' })).status).toBe(401)
  })

  it('a POST from another site is refused before the session is read', async () => {
    for (const [, r] of byAuth('player').filter(([, x]) => x.method === 'POST')) expect((await anonymous(r, { Origin: 'https://evil.example' })).status, r.key).toBe(403)
  })
})
