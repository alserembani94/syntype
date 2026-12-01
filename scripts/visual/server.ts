/**
 * The local site for the checks: the built app and the real Worker
 * (wrangler dev) with a fresh local database, migrated and seeded with
 * scripts/visual/fixtures/seed.sql. Runs from `root` (this checkout, or a
 * worktree of an older commit when comparing), on VISUAL_PORT, or else the
 * first free port from 8787 (config.ts, port.ts), which it prints.
 *
 * The app is built into its own folder, .visual/dist-<variant>/, never dist/,
 * so a check stopped halfway (or measure:renders' profiling build) can't leave
 * a strange build where `npm run build` and deploys look. Whatever builds or
 * starts the server holds .visual/lock until it exits, so two checks in one
 * checkout can't share a build or the port by accident.
 */
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, linkSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BASE, FIRST_PORT, FIXED_PORT, OUT_DIR, TEST_VARS, setPort } from './config'
import { freePort } from './port'

/**
 * The environment for child processes. Vite (which runs these scripts) sets
 * NODE_ENV=development; a build that inherited it would be React's development
 * build, so it's reset. Wrangler's metrics are off (their hosts aren't needed).
 */
const childEnv = () => ({ ...process.env, NODE_ENV: 'production', CI: '1', WRANGLER_SEND_METRICS: 'false' })

const npx = (root: string, args: string[]) => execFileSync('npx', args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: childEnv() })

/** Where a build of the app for the checks goes: 'app' (the normal build) or 'profile' (measure:renders). */
const distOf = (root: string, variant = 'app') => join(root, OUT_DIR, `dist-${variant}`)

const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    // EPERM: it exists, but belongs to someone else.
    return (e as NodeJS.ErrnoException).code === 'EPERM'
  }
}

const locked = new Set<string>()
/**
 * Takes .visual/lock for this process, once; it's removed on exit. A lock
 * whose process is gone (killed, crashed) is stale and taken over.
 */
function lock(root: string) {
  const file = join(root, OUT_DIR, 'lock')
  if (locked.has(file)) return
  mkdirSync(join(root, OUT_DIR), { recursive: true })
  // run.mjs puts the script being run in argv[1].
  const script = basename(process.argv[1] ?? 'a visual check', '.ts')
  const code = (e: unknown) => (e as NodeJS.ErrnoException).code
  // The lock appears whole or not at all: written to a file of our own, then hard-linked into place (fails if it exists).
  const mine = `${file}.${process.pid}`
  writeFileSync(mine, JSON.stringify({ pid: process.pid, script }))
  try {
    for (let tries = 0; ; tries++) {
      if (tries > 10) throw new Error(`Couldn't take ${file}; delete it if no visual check is running.`)
      try {
        linkSync(mine, file)
        break
      } catch (e) {
        if (code(e) !== 'EEXIST') throw e
      }
      let text: string
      try {
        text = readFileSync(file, 'utf8')
      } catch (e) {
        if (code(e) === 'ENOENT') continue // released meanwhile: try again
        throw e
      }
      let held: { pid?: number; script?: string } = {}
      try {
        held = JSON.parse(text)
      } catch {
        /* unreadable: stale */
      }
      if (held.pid && held.pid !== process.pid && alive(held.pid)) {
        throw new Error(`${held.script ?? 'Another visual check'} is already running (pid ${held.pid}); wait for it or stop it. (Lock: ${file})`)
      }
      // Stale. Move it aside rather than deleting it, and check it's still the stale one: another process
      // may have taken it over meanwhile, and its fresh lock then goes back into place.
      const aside = `${file}.stale-${process.pid}`
      try {
        renameSync(file, aside)
      } catch (e) {
        if (code(e) === 'ENOENT') continue
        throw e
      }
      if (readFileSync(aside, 'utf8') !== text) {
        try {
          linkSync(aside, file)
        } catch (e) {
          // A third process took the empty slot before the fresh lock went back: both it and the lock's
          // owner then run. Keeping the moved file wouldn't stop that (the owner's lock is no longer at
          // `file`), so it's accepted: it needs three starts at once over a stale lock in one checkout.
          // The two then run on different ports (startServer takes the next free one) but share this
          // checkout's build and .visual/state, which the later one deletes and re-seeds, so the earlier
          // one's check may fail and needs a rerun. Nothing outside .visual/ is touched.
          if (code(e) !== 'EEXIST') throw e
        }
      }
      rmSync(aside, { force: true })
    }
  } finally {
    rmSync(mine, { force: true })
  }
  locked.add(file)
  process.once('exit', () => rmSync(file, { force: true }))
  // Ctrl-C and kill end the process without 'exit' unless handled.
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => process.exit(signal === 'SIGINT' ? 130 : 143))
}

/** Builds the app (game, admin and pages, as `npm run build` does) into distOf(root, variant). */
export function build(root: string, variant = 'app') {
  lock(root)
  const out = distOf(root, variant)
  const run = (cmd: string, args: string[]) => execFileSync(cmd, args, { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: childEnv() })
  run('npx', ['tsc', '-b'])
  run('npx', ['vite', 'build', '--outDir', out, '--emptyOutDir'])
  run('npx', ['vite', 'build', '--config', 'vite.admin.config.ts', '--outDir', out])
  run('node', ['scripts/build-pages.mjs', '--out', out])
  return out
}

export async function startServer(root: string, seed: string, { variant = 'app' } = {}) {
  lock(root)
  const assets = distOf(root, variant)
  if (!existsSync(join(assets, 'index.html'))) throw new Error(`No build at ${assets}: run without --no-build first.`)
  // VISUAL_PORT is checked now, before the database work: someone else's server there is an error.
  if (FIXED_PORT !== undefined && (await serving())) throw new Error(`Something is already serving ${BASE}; stop it first, or set VISUAL_PORT to another port.`)
  const state = join(root, OUT_DIR, 'state')
  rmSync(state, { recursive: true, force: true })
  npx(root, ['wrangler', 'd1', 'migrations', 'apply', 'syntype', '--local', '--persist-to', state])
  if (!existsSync(seed)) throw new Error(`No fixtures at ${seed}: run npm run visual:fixtures`)
  npx(root, ['wrangler', 'd1', 'execute', 'syntype', '--local', '--persist-to', state, '--file', seed])
  const vars = Object.entries(TEST_VARS).flatMap(([k, v]) => ['--var', `${k}:${v}`])
  // A token only this run's build serves, so a server that answers on our port is known to be ours,
  // not another worktree's that took the port while wrangler was starting.
  const token = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`
  writeFileSync(join(assets, RUN_TOKEN), token)
  // Without VISUAL_PORT, the first free port from 8787. The .visual/lock covers one checkout only, so
  // checks in other worktrees may want the same port: it's chosen only now, after the build and the
  // database, to keep the gap before wrangler takes it short, and if another check takes it in that
  // gap anyway, the next free one is tried.
  let port = FIXED_PORT ?? FIRST_PORT
  for (let tries = 0; ; tries++) {
    if (FIXED_PORT === undefined) {
      port = await freePort(port)
      setPort(port)
      if (await serving()) {
        port++
        continue
      }
    }
    // --assets replaces only the config's assets directory; its binding and run_worker_first stay.
    const server = await launch(root, ['--port', String(port), '--assets', assets, '--persist-to', state, ...vars], token)
    if (server !== 'port taken') {
      console.log(`Local server: ${BASE}${FIXED_PORT === undefined ? ` (the first free port from ${FIRST_PORT}; VISUAL_PORT sets one)` : ' (VISUAL_PORT)'}`)
      // config.ts's BASE says the same, for the checks that import it.
      return { ...server, base: BASE }
    }
    if (FIXED_PORT !== undefined || tries >= 10) throw new Error(`wrangler dev couldn't listen on ${BASE}: something else took the port.`)
    port++
  }
}

/** Whether anything answers at BASE. */
const serving = () =>
  fetch(`${BASE}/api/health`).then(
    () => true,
    () => false,
  )

/** A file in the build that holds this run's token (startServer); a static asset, so the Worker doesn't see it. */
const RUN_TOKEN = 'visual-run.txt'

/**
 * Starts wrangler dev with these arguments and waits until BASE answers as this
 * run's server: health is fine, BASE serves `token`, and wrangler is still
 * running. 'port taken' if it couldn't listen there.
 */
async function launch(root: string, args: string[], token: string) {
  const child = spawn('npx', ['wrangler', 'dev', ...args, '--show-interactive-dev-session=false'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: childEnv(),
    // Its own process group, so stopping it stops wrangler's workerd too.
    detached: true,
  })
  const kill = () => {
    try {
      process.kill(-child.pid!, 'SIGTERM')
    } catch {
      /* already gone */
    }
  }
  // Its own process group doesn't get the terminal's Ctrl-C, so stop it when this process ends however it ends.
  process.once('exit', kill)
  let output = ''
  child.stdout.on('data', (d) => (output += d))
  child.stderr.on('data', (d) => (output += d))
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) {
      process.off('exit', kill)
      if (/EADDRINUSE|address already in use/i.test(output)) return 'port taken' as const
      throw new Error(`wrangler dev exited:\n${output}`)
    }
    const ok =
      (await fetch(`${BASE}/api/health`).then(
        (r) => r.ok,
        () => false,
      )) &&
      (await fetch(`${BASE}/${RUN_TOKEN}`).then(
        async (r) => r.ok && (await r.text()) === token,
        () => false,
      )) &&
      child.exitCode === null
    if (ok) {
      return {
        stop: async () => {
          const exited = new Promise((r) => (child.exitCode !== null ? r(null) : child.once('exit', r)))
          kill()
          await Promise.race([exited, new Promise((r) => setTimeout(r, 5000))])
          process.off('exit', kill)
        },
      }
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  kill()
  throw new Error(`wrangler dev didn't start:\n${output}`)
}

/**
 * Whether the module at `url` (its import.meta.url) is the script run.mjs was
 * asked to run, rather than one imported by another (check:pages runs the
 * CSP, controls and accessibility checks on one build and server).
 */
export function isEntry(url: string): boolean {
  const entry = process.argv[1]
  if (!entry) throw new Error('No script named: run checks through scripts/visual/run.mjs <script>.')
  const real = (path: string) => (existsSync(path) ? realpathSync(path) : path)
  const module = real(fileURLToPath(url))
  if (real(resolve(entry)) === module) return true
  // Fail closed: a script asked for by name that doesn't recognise itself (a symlink, another spelling of
  // the path) would otherwise run nothing and exit 0, which reads as a pass.
  if (basename(entry) === basename(module)) throw new Error(`${entry} was asked for but didn't match its own path (${module}); nothing ran.`)
  return false
}

/**
 * Runs a check as its own command: builds the app (unless --no-build),
 * starts the local server, runs the check, stops the server, and exits 1 if
 * the check failed.
 */
export async function runAlone(check: () => Promise<boolean>) {
  const root = process.cwd()
  if (!process.argv.includes('--no-build')) build(root)
  const server = await startServer(root, join(root, 'scripts/visual/fixtures/seed.sql'))
  let ok = false
  try {
    ok = await check()
  } finally {
    await server.stop()
  }
  if (!ok) process.exitCode = 1
}
