/**
 * The local site for the checks: the built app and the real Worker
 * (wrangler dev) with a fresh local database, migrated and seeded with
 * scripts/visual/fixtures/seed.sql. Runs from `root` (this checkout, or a
 * worktree of an older commit when comparing), on PORT (config.ts).
 *
 * The app is built into its own folder, .visual/dist-<variant>/, never dist/,
 * so a check stopped halfway (or bench:renders' profiling build) can't leave
 * a strange build where `npm run build` and deploys look. Whatever builds or
 * starts the server holds .visual/lock until it exits, so two checks can't
 * share a build or the port by accident.
 */
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { BASE, OUT_DIR, PORT, TEST_VARS } from './config'

/**
 * The environment for child processes. Vite (which runs these scripts) sets
 * NODE_ENV=development; a build that inherited it would be React's development
 * build, so it's reset. Wrangler's metrics are off (their hosts aren't needed).
 */
const childEnv = () => ({ ...process.env, NODE_ENV: 'production', CI: '1', WRANGLER_SEND_METRICS: 'false' })

const npx = (root: string, args: string[]) => execFileSync('npx', args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: childEnv() })

/** Where a build of the app for the checks goes: 'app' (the normal build) or 'profile' (bench:renders). */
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
  for (let tries = 0; ; tries++) {
    try {
      writeFileSync(file, JSON.stringify({ pid: process.pid, script }), { flag: 'wx' })
      break
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST' || tries > 2) throw e
      let held: { pid?: number; script?: string } = {}
      try {
        held = JSON.parse(readFileSync(file, 'utf8'))
      } catch {
        /* half-written or unreadable: treated as stale */
      }
      if (held.pid && held.pid !== process.pid && alive(held.pid)) {
        throw new Error(`${held.script ?? 'Another visual check'} is already running (pid ${held.pid}); wait for it or stop it. (Lock: ${file})`)
      }
      rmSync(file, { force: true })
    }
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
  if (await fetch(`${BASE}/api/health`).then(() => true, () => false)) throw new Error(`Something is already serving ${BASE}; stop it first, or set VISUAL_PORT to another port.`)
  const state = join(root, OUT_DIR, 'state')
  rmSync(state, { recursive: true, force: true })
  npx(root, ['wrangler', 'd1', 'migrations', 'apply', 'syntype', '--local', '--persist-to', state])
  if (!existsSync(seed)) throw new Error(`No fixtures at ${seed}: run npm run visual:fixtures`)
  npx(root, ['wrangler', 'd1', 'execute', 'syntype', '--local', '--persist-to', state, '--file', seed])
  const vars = Object.entries(TEST_VARS).flatMap(([k, v]) => ['--var', `${k}:${v}`])
  // --assets replaces only the config's assets directory; its binding and run_worker_first stay.
  const child = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--assets', assets, '--persist-to', state, '--show-interactive-dev-session=false', ...vars], {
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
    if (child.exitCode !== null) throw new Error(`wrangler dev exited:\n${output}`)
    const ok = await fetch(`${BASE}/api/health`).then((r) => r.ok, () => false)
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
