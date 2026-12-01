/**
 * The pre-push hook (.githooks/pre-push), run as git runs it: in a throwaway
 * repository, with the refs being pushed on stdin and a fake npm first on PATH
 * that prints a line and exits with FAKE_VERIFY_STATUS. Nothing is pushed.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const HOOK = resolve('.githooks/pre-push')
const ZEROS = '0'.repeat(40)

let repo: string
let bin: string
let head: string
const logDir = () => join(repo, '.visual/pre-push')
const logs = () => readdirSync(logDir()).filter((f) => f.endsWith('.log'))

const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim()

/** Runs the hook with these ref lines on stdin. */
function push(lines: string[], status = 0) {
  const out = spawnSync('sh', [HOOK, 'origin', 'https://example.invalid/repo.git'], {
    cwd: repo,
    input: lines.map((l) => `${l}\n`).join(''),
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, FAKE_VERIFY_STATUS: String(status) },
  })
  return { status: out.status, stdout: out.stdout, stderr: out.stderr }
}
const toMain = (sha = head) => `refs/heads/work ${sha} refs/heads/main ${ZEROS}`

beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), 'pre-push-'))
  repo = join(dir, 'repo')
  bin = join(dir, 'bin')
  mkdirSync(repo)
  mkdirSync(bin)
  writeFileSync(join(bin, 'npm'), '#!/bin/sh\necho "fake npm $*"\necho "fake npm stderr" >&2\nexit "${FAKE_VERIFY_STATUS:-0}"\n')
  chmodSync(join(bin, 'npm'), 0o755)
  git('init', '-q')
  // As in the repo: .visual is ignored, so the logs leave the tree clean.
  writeFileSync(join(repo, '.gitignore'), '.visual\n')
  git('add', '.gitignore')
  git('-c', 'commit.gpgsign=false', '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'first')
  head = git('rev-parse', 'HEAD')
})

afterAll(() => rmSync(resolve(repo, '..'), { recursive: true, force: true }))

describe('the pre-push hook', () => {
  it('does nothing for a push that leaves main alone, or deletes a ref', () => {
    const r = push([`refs/heads/work ${head} refs/heads/work ${ZEROS}`, `(delete) ${ZEROS} refs/heads/main ${head}`])
    expect(r.status).toBe(0)
    expect(r.stdout).not.toContain('fake npm')
  })

  it('refuses a push to main of a commit that is not HEAD, with the --no-verify note', () => {
    const r = push([toMain('1'.repeat(40))])
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('but HEAD is')
    expect(r.stderr).toContain('--no-verify')
    expect(r.stdout).not.toContain('fake npm')
  })

  it('refuses a dirty working copy, with the --no-verify note', () => {
    writeFileSync(join(repo, 'untracked.txt'), 'x')
    try {
      const r = push([toMain()])
      expect(r.status).toBe(1)
      expect(r.stderr).toContain('untracked')
      expect(r.stderr).toContain('--no-verify')
    } finally {
      rmSync(join(repo, 'untracked.txt'))
    }
  })

  it('runs verify for a push of HEAD to main, to the terminal and a log', () => {
    const r = push([toMain()])
    expect(r.status).toBe(0)
    expect(r.stdout).toContain('fake npm run verify')
    expect(r.stdout).toContain('fake npm stderr')
    const newest = logs().sort().at(-1)!
    expect(r.stderr).toContain(join(logDir(), newest))
    expect(readFileSync(join(logDir(), newest), 'utf8')).toContain('fake npm run verify\nfake npm stderr')
    expect(r.stderr).not.toContain('failed')
    // The log leaves the tree clean for the next push.
    expect(git('status', '--porcelain')).toBe('')
  })

  it('fails when verify fails, and names the log', () => {
    const r = push([toMain()], 1)
    expect(r.status).toBe(1)
    const newest = logs().sort().at(-1)!
    expect(r.stderr).toContain(`verify failed, so nothing was pushed. Its output is in ${join(logDir(), newest)}`)
    expect(readFileSync(join(logDir(), newest), 'utf8')).toContain('fake npm run verify')
    expect(readdirSync(logDir()).some((f) => f.endsWith('.status'))).toBe(false)
  })

  it('keeps only the newest 10 logs', () => {
    for (let i = 0; i < 12; i++) writeFileSync(join(logDir(), `2000-01-01T00-00-${String(i).padStart(2, '0')}Z-1.log`), 'old')
    push([toMain()])
    const kept = logs()
    expect(kept).toHaveLength(10)
    // The new runs' logs (from 2026 on) outrank the made-up ones from 2000.
    expect(kept.filter((f) => !f.startsWith('2000-'))).toHaveLength(3)
    expect(kept).not.toContain('2000-01-01T00-00-00Z-1.log')
  })
})

describe('the repo', () => {
  it('ignores the hook’s logs', () => {
    expect(execFileSync('git', ['check-ignore', '.visual/pre-push/x.log'], { encoding: 'utf8' }).trim()).toBe('.visual/pre-push/x.log')
  })
})
