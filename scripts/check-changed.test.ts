import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { matchesGlob } from 'node:path'
import { describe, expect, it } from 'vitest'
import { blockOwners, changedThemes, childEnv, FILE_READERS, parseDiff, plan, ROWS, rowFiles, shown, type Changed } from './check-changed'

const TRACKED = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter(Boolean)
const isGlob = (p: string) => /[*?{[]/.test(p)
const modified = (...paths: string[]): Changed[] => paths.map((path) => ({ path, status: 'M' }))
const commands = (changed: Changed[], diffs = {}) =>
  plan(changed, diffs)
    .filter((c) => c.kind === 'run')
    .map((c) => c.command)

describe('the matrix names real paths', () => {
  it.each(ROWS.flatMap((r) => r.patterns.map((p) => [r.id, p])))('%s: %s', (_, pattern) => {
    expect(isGlob(pattern) ? TRACKED.some((f) => matchesGlob(f, pattern)) : existsSync(pattern)).toBe(true)
  })

  it.each(ROWS.flatMap((r) => r.examples.map((e) => [r.id, e])))('%s catches %s', (id, example) => {
    expect(existsSync(example)).toBe(true)
    expect(
      rowFiles(
        ROWS.find((r) => r.id === id)!,
        modified(example),
      ),
    ).toEqual([example])
  })

  it('names tests that exist, for files that exist', () => {
    for (const r of FILE_READERS) {
      for (const t of r.tests) expect(existsSync(t), t).toBe(true)
      for (const p of r.patterns)
        expect(
          TRACKED.some((f) => matchesGlob(f, p)),
          p,
        ).toBe(true)
    }
  })
})

describe('plan', () => {
  it('asks for types, lint, unused code and the related tests on any code change', () => {
    expect(commands(modified('src/lib/stats.ts'))).toEqual([
      'npx tsc -b',
      'npm run lint',
      'npm run check:unused',
      'npx vitest related --run src/lib/stats.ts',
      'npx vitest run src/styles/tailwind.test.ts src/languages/catalog.test.ts',
    ])
  })

  it('runs the render test for the editor, the page checks last, and lists measurements apart', () => {
    const checks = plan(modified('src/styles/editor.css'))
    const run = commands(modified('src/styles/editor.css'))
    expect(run).toContain('npx vitest run src/typing-renders.browser.test.tsx')
    expect(run.at(-1)).toBe('npm run check:pages')
    expect(run.some((c) => /measure:|check:visual/.test(c))).toBe(false)
    const measures = checks.filter((c) => c.kind === 'measure').map((c) => c.command)
    expect(measures).toEqual(['npm run measure:restyle', 'npm run measure:renders', 'npm run check:visual'])
    expect(checks.some((c) => c.kind === 'reminder' && c.command.includes('review-screen'))).toBe(true)
  })

  it('leaves the slow checks out for a test file alone', () => {
    expect(commands(modified('src/components/cat.browser.test.tsx')).some((c) => c.includes('check:pages'))).toBe(false)
  })

  it('checks the build: its size budget, then the pages', () => {
    const checks = plan(modified('index.html'))
    expect(commands(modified('index.html')).slice(-2)).toEqual(['npm run build', 'npm run check:pages'])
    expect(checks.filter((c) => c.kind === 'measure').map((c) => c.command)).toEqual(['npm run measure:bundle'])
  })

  it('checks the changed theme, and only that one', () => {
    const css = 'src/themes/themes.css'
    const line =
      readFileSync(css, 'utf8')
        .split('\n')
        .findIndex((l) => l.includes('[data-syntype-theme="phosphor"]')) + 2
    const checks = plan(modified(css), { [css]: { lines: [line], text: [] } })
    expect(commands(modified(css), { [css]: { lines: [line], text: [] } }).at(-1)).toBe('npm run check:pages -- --themes phosphor')
    expect(checks.filter((c) => c.kind === 'measure').map((c) => c.command)).toEqual(['npm run measure:contrast', 'npm run check:visual'])
  })

  it('never checks every theme: a shared change checks Light and Dark', () => {
    expect(commands(modified('src/themes/index.ts')).at(-1)).toBe('npm run check:pages')
  })

  it('checks Light and Dark with the changed theme when a screen changes too', () => {
    const css = 'src/themes/themes.css'
    const line =
      readFileSync(css, 'utf8')
        .split('\n')
        .findIndex((l) => l.includes('[data-syntype-theme="tritanopia"]')) + 2
    expect(commands(modified(css, 'src/components/Results.tsx'), { [css]: { lines: [line], text: [] } }).at(-1)).toBe('npm run check:pages -- --themes light,dark,tritanopia')
  })

  it('runs the API tests and reminds of the schema rule for a migration', () => {
    const checks = plan([{ path: 'migrations/0008_new.sql', status: 'A' }])
    expect(checks.map((c) => c.command)).toContain('npx vitest run worker')
    expect(checks.some((c) => c.kind === 'reminder' && c.command.includes('expand first'))).toBe(true)
  })

  it('rebuilds the Languages page and reminds to republish it', () => {
    const checks = plan([{ path: 'src/languages/zig/meta.ts', status: '?' }])
    expect(checks.map((c) => c.command)).toContain('npm run build:languages')
    expect(
      checks
        .filter((c) => c.kind === 'reminder')
        .map((c) => c.command)
        .join(),
    ).toMatch(/Languages artifact.*og-image/)
  })

  it('runs the hook’s test for a change to the pre-push hook', () => {
    expect(commands(modified('.githooks/pre-push'))).toEqual(['npx vitest run scripts/pre-push.test.ts'])
  })

  it('runs only the CLAUDE.md test for CLAUDE.md, a doc or a skill', () => {
    for (const file of ['CLAUDE.md', 'README.md', 'docs/backlog.md', '.claude/skills/release/deploy.md', 'scripts/visual/README.md'])
      expect(commands(modified(file)), file).toEqual(['npx vitest run src/test/claude-md.test.ts'])
  })

  it('runs the language tests for a change to snippets alone, which nothing imports as a module', () => {
    const run = commands(modified('src/languages/python/snippets.txt'))
    expect(run).toEqual(['npx vitest run src/languages', 'npm run build:languages'])
  })

  it('reminds to run npm install first when the lockfile changed, and only then', () => {
    const reminders = (changed: Changed[]) =>
      plan(changed)
        .filter((c) => c.kind === 'reminder')
        .map((c) => c.command)
    expect(reminders(modified('package-lock.json', 'src/lib/engine.ts'))[0]).toMatch(/^Run npm install .*package-lock\.json changed/)
    expect(reminders(modified('package.json')).join()).not.toContain('npm install')
    expect(reminders([{ path: 'package-lock.json', status: 'D' }]).join()).not.toContain('npm install')
  })

  it('reminds of the engine version for a change replay goes through', () => {
    const reminders = plan(modified('src/lib/engine.ts'))
      .filter((c) => c.kind === 'reminder')
      .map((c) => c.command)
    expect(reminders.join()).toMatch(/ENGINE_VERSION.*engineOptions.*record:golden/)
  })

  it('runs the CLAUDE.md test when a file is deleted or renamed, in case CLAUDE.md names it', () => {
    expect(commands([{ path: 'docs/old.md', status: 'D' }])).toEqual(['npx vitest run src/test/claude-md.test.ts'])
  })

  it('keeps each path one argument, spawned without a shell', () => {
    const check = plan([{ path: 'src/lib/a b;rm x.ts', status: 'A' }]).find((c) => c.command.startsWith('npx vitest related'))!
    expect(check.argv).toEqual(['npx', 'vitest', 'related', '--run', 'src/lib/a b;rm x.ts'])
    expect(check.command).toBe("npx vitest related --run 'src/lib/a b;rm x.ts'")
    expect(shown(['echo', "it's"])).toBe(`echo 'it'\\''s'`)
  })

  it('runs every test when many modules change', () => {
    const many = Array.from({ length: 41 }, (_, i) => `src/lib/m${i}.ts`)
    expect(commands(many.map((path) => ({ path, status: 'A' })))).toContain('npx vitest run')
  })
})

describe('which themes changed', () => {
  const owners = blockOwners(readFileSync('src/themes/themes.css', 'utf8'))
  const lines = readFileSync('src/themes/themes.css', 'utf8').split('\n')
  const ownerOf = (match: (l: string) => boolean, offset = 1) => owners[lines.findIndex(match) + offset]

  it('reads each theme block, and the System dark block as Syntype Dark', () => {
    expect(ownerOf((l) => l.startsWith('[data-syntype-theme="tritanopia"]'))).toEqual(['tritanopia'])
    expect(ownerOf((l) => l.startsWith('[data-syntype-theme="hc-light"]'), 0)).toEqual(['hc-light'])
    expect(ownerOf((l) => l.includes(':root:not([data-theme="light"])'))).toEqual(['dark'])
    expect(ownerOf((l) => l.startsWith('[data-syntype-theme="light"]'))).toEqual(['light'])
  })

  it('counts shared rules as every theme, and comments as none', () => {
    expect(ownerOf((l) => l.startsWith('@property'), 0)).toBe('all')
    expect(ownerOf((l) => l.startsWith(':root {'))).toBe('all')
    expect(owners[0]).toBeUndefined()
  })

  it('maps a primitive to the themes of its family', () => {
    const text = ['  --onedark-red: #e06c75; /* x */']
    expect(changedThemes(['src/design/primitives.css'], { 'src/design/primitives.css': { lines: [], text } })).toEqual(['one-dark-pro'])
    expect(changedThemes(['src/design/primitives.css'], { 'src/design/primitives.css': { lines: [], text: ['  --radius-lg: 8px;'] } })).toBe('all')
    expect(changedThemes(['src/themes/index.ts'], {})).toBe('all')
  })
})

describe('parseDiff', () => {
  it('reads changed line numbers and text', () => {
    const diff = ['diff --git a/x b/x', '--- a/x', '+++ b/x', '@@ -3 +3 @@', '-old', '+new', '@@ -10,2 +9,0 @@', '-gone', '-also'].join('\n')
    expect(parseDiff(diff)).toEqual({ lines: [3, 9], text: ['old', 'new', 'gone', 'also'] })
  })
})

describe('running the checks', () => {
  // check:changed runs inside Vite, which sets NODE_ENV=development: a build started
  // with that inherited bundles React's development runtime and fails the size budget.
  it("doesn't pass its own NODE_ENV to the checks it runs", () => {
    const env = childEnv({ NODE_ENV: 'development', PATH: '/bin', HOME: '/root' })
    expect(env).not.toHaveProperty('NODE_ENV')
    expect(env).toMatchObject({ PATH: '/bin', HOME: '/root' })
  })
})
