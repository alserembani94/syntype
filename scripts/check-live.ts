/**
 * npm run check:live [-- --url <origin>] [--local [--no-build]]
 *
 * A smoke check of the deployed site, after a deploy: opens the home page, a
 * language page, the leaderboard, Settings and My runs in Chromium, and calls
 * the API's public read-only routes a visitor's page uses. Each page must
 * answer 200 with its own title, mount the app, and log no console errors or
 * Content Security Policy violations; /api/health must name the newest
 * migration in migrations/ as applied (live-migration.ts), so a deploy whose
 * migrations didn't run fails here. Prints a pass/fail table; exits 1 on any
 * failure.
 *
 * The site is SITE_URL (src/seo/site.ts) unless --url names another origin.
 * --local checks the local build instead, served the way the visual checks
 * serve it (scripts/visual/server.ts, made-up data), for trying a change to
 * this script without touching the live site.
 *
 * Only GET requests, and only routes anyone may call: it never writes. The
 * API is called from a page of the site, as its own script calls it.
 */
import { join } from 'node:path'
import { chromium, type Browser, type ConsoleMessage, type Page } from 'playwright'
import { LANGUAGES } from '../src/languages'
import { allPages, SITE_URL, VIEW_PAGES } from '../src/seo/site'
import { migrationProblem, newestMigration } from './live-migration'

const args = process.argv.slice(2)
/** A flag's value; a flag given without one is an error, not a silent default. */
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`)
  if (i < 0) return undefined
  const value = args[i + 1]
  if (!value || value.startsWith('--')) throw new Error(`--${name} needs a value: --${name} https://example.com`)
  return value
}
const local = args.includes('--local')
if (args.includes('--help')) {
  console.log(`npm run check:live [-- --url <origin>] [--local [--no-build]]

Smoke-checks the deployed site (${SITE_URL}): five pages load with their titles,
mount, and log no errors or CSP violations; the public read-only API answers,
and its database has the newest migration in migrations/.
  --url <origin>  check another deployment
  --local         check the local build on the visual checks' server instead
  --no-build      with --local, reuse the last build in .visual/dist-app/`)
  process.exit(0)
}

/** The pages to open: each with the title its HTML and the app must show, and what shows it mounted. */
const pages = allPages(LANGUAGES)
const titleOf = (path: string) => pages.find((p) => p.path === path)!.title
const PAGES = [
  { path: '/', title: titleOf('/'), ready: 'pre.code' },
  { path: '/python', title: titleOf('/python'), ready: 'pre.code' },
  { path: VIEW_PAGES.board.path, title: VIEW_PAGES.board.title, ready: 'h1, h2' },
  { path: VIEW_PAGES.settings.path, title: VIEW_PAGES.settings.title, ready: 'h1, h2' },
  { path: VIEW_PAGES.runs.path, title: VIEW_PAGES.runs.title, ready: 'h1, h2' },
]

/** Third-party files a page may fail to load without failing the check (see checkPage). */
const OPTIONAL = ['https://static.cloudflareinsights.com/']

interface Result {
  what: string
  ok: boolean
  detail: string
}
const results: Result[] = []
const record = (what: string, problems: string[]) => results.push({ what, ok: problems.length === 0, detail: problems.join('; ') || 'ok' })

async function checkPage(browser: Browser, base: string, p: (typeof PAGES)[number]) {
  const context = await browser.newContext()
  const page = await context.newPage()
  const problems: string[] = []
  await page.addInitScript(() => {
    const seen: string[] = []
    ;(window as unknown as { __csp: string[] }).__csp = seen
    document.addEventListener('securitypolicyviolation', (e) => seen.push(`${e.violatedDirective} ${e.blockedURI || '(inline)'}`))
  })
  page.on('console', (m: ConsoleMessage) => {
    const from = m.location().url
    // Cloudflare's analytics beacon is added by Cloudflare, not the app, and blocked by many networks
    // and ad blockers; the site works without it. A CSP violation for it would still be reported.
    if (/^net::|Failed to load resource/.test(m.text()) && OPTIONAL.some((host) => from.startsWith(host))) return
    if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 120)}${from ? ` (${from.slice(0, 80)})` : ''}`)
  })
  page.on('pageerror', (e) => problems.push(`error: ${e.message.slice(0, 160)}`))
  try {
    const res = await page.goto(base + p.path, { waitUntil: 'load', timeout: 30_000 })
    if (res?.status() !== 200) problems.push(`status ${res?.status() ?? 'none'}`)
    const served = (await res?.text())?.match(/<title>([^<]*)<\/title>/)?.[1]
    if (served !== p.title) problems.push(`HTML title "${served}"`)
    await page.locator('nav[aria-label="Sections"]').waitFor({ timeout: 15_000 })
    await page.locator(p.ready).first().waitFor({ timeout: 15_000 })
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => problems.push('still loading after 15 s'))
    const title = await page.title()
    if (title !== p.title) problems.push(`title "${title}"`)
  } catch (e) {
    problems.push(`didn’t load or mount: ${(e as Error).message.split('\n')[0]}`)
  }
  const csp = await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []).catch(() => [])
  problems.push(...csp.map((v) => `CSP: ${v}`))
  record(`page ${p.path}`, problems)
  await context.close()
}

/** Fetches a public JSON route from a page of the site; records the problems with its answer, and returns it. */
async function api<T>(page: Page, path: string, check: (body: T) => string[]): Promise<T | undefined> {
  // Long ids (a board's fingerprint) shortened for the table.
  const what = `GET ${path.replace(/[0-9a-f]{64}/, (h) => `${h.slice(0, 8)}…`)}`
  const answer: { status: number; body: unknown; error?: string } = await page
    .evaluate(async (p) => {
      const res = await fetch(p, { headers: { Accept: 'application/json' }, credentials: 'omit' })
      return { status: res.status, body: res.status === 200 ? await res.json() : null }
    }, path)
    .catch((e: Error) => ({ status: 0, body: null, error: e.message.split('\n')[0] }))
  if (answer.status !== 200) return void record(what, [answer.error ? `no answer: ${answer.error}` : `status ${answer.status}`])
  record(what, check(answer.body as T))
  return answer.body as T
}

/** The public, read-only routes a visitor's page calls (ROUTES, worker/lib/api.ts). */
async function checkApi(browser: Browser, base: string) {
  type Boards = { language: string; snippets: { fingerprint: string }[] }
  type Board = { rows: { runId: string; hasLog: boolean }[] }
  const page = await browser.newPage()
  await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' }).catch(() => {})
  // Healthy, and migrated to the newest file in migrations/ (a deploy applies them first).
  const newest = newestMigration(join(process.cwd(), 'migrations'))
  await api<{ ok: boolean; database: boolean; tables: boolean; migration?: unknown }>(page, '/api/health', (b) => {
    const problems = b.ok && b.database && b.tables ? [] : [`unhealthy: ${JSON.stringify(b)}`]
    const migration = migrationProblem(b.migration, newest, local)
    return migration ? [...problems, migration] : problems
  })
  await api<{ signedIn: boolean }>(page, '/api/me', (b) => (b.signedIn === false ? [] : ['signed in without a cookie?']))
  const boards = await api<Boards>(page, '/api/boards?lang=python', (b) => (b.language === 'python' && b.snippets?.length ? [] : ['no python snippets']))
  const fingerprint = boards?.snippets[0]?.fingerprint
  if (!fingerprint) return
  const board = await api<Board>(page, `/api/boards/${fingerprint}?aids=any`, (b) => (Array.isArray(b.rows) ? [] : ['no rows']))
  // A replay too, when the board has a run with its keystrokes kept.
  const replay = board?.rows.find((r) => r.hasLog)
  if (replay) await api<{ runId: string }>(page, `/api/replays/${encodeURIComponent(replay.runId)}`, (b) => (b.runId === replay.runId ? [] : ['a different run']))
}

let base = new URL(opt('url') ?? SITE_URL).origin
let stop: (() => Promise<void>) | undefined
if (local) {
  // The visual checks' local site: their build (.visual/dist-app/) and server, with made-up data.
  const { build, startServer } = await import('./visual/server')
  const root = process.cwd()
  if (!args.includes('--no-build')) build(root)
  // The server picks a free port when 8787 is taken: use the address it started on, never one read before.
  const server = await startServer(root, join(root, 'scripts/visual/fixtures/seed.sql'))
  stop = server.stop
  base = server.base
}
const browser = await chromium.launch()
try {
  console.log(`Checking ${base}`)
  for (const p of PAGES) await checkPage(browser, base, p)
  await checkApi(browser, base)
} finally {
  await browser.close()
  await stop?.()
}

const width = Math.max(...results.map((r) => r.what.length))
for (const r of results) console.log(`${r.ok ? 'pass' : 'FAIL'}  ${r.what.padEnd(width)}  ${r.detail}`)
const failed = results.filter((r) => !r.ok).length
console.log(failed ? `\n${failed} of ${results.length} failed.` : `\nAll ${results.length} passed.`)
if (failed) process.exitCode = 1
