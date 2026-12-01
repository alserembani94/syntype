/**
 * npm run check:changed [-- --base <ref>] [--run]
 *
 * Picks the checks a change needs from the files changed since a base
 * (default origin/main): committed on this branch since it left the base,
 * staged, unstaged and untracked. Prints the plan (each check, why, and which
 * files triggered it); with --run, runs them in order and stops at the first
 * failure. The page checks (check:pages: CSP, controls, then accessibility)
 * run alone and last, because they're the slowest. Measurements (benchmarks,
 * reports, screenshots) are listed with when to take them, and never run:
 * they answer a question rather than pass or fail. `npm run verify` is the
 * gate before any push to main, whatever this says.
 *
 * The matrix is ROWS below, as data; check-changed.test.ts checks that every
 * pattern still matches a real path, and the example paths each row names.
 * Runs through Vite (scripts/visual/run.mjs), which can load src/themes.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { matchesGlob } from 'node:path'
import { THEMES, FAMILIES, SYSTEM_THEME } from '../src/themes'

/** A changed file: its path and git's status letter (A added, M modified, D deleted, R renamed, ? untracked). */
export interface Changed {
  path: string
  status: string
}

/** One check: a command --run runs, a reminder it only prints, or a measurement to take when its question comes up. */
interface Check {
  /** The command as a person would type it (shown), or the reminder's text. */
  command: string
  /** For a check --run runs: the program and its arguments, spawned without a shell. */
  argv?: string[]
  /** The row that asked for it, and why. */
  why: string
  /** The files that triggered it. */
  files: string[]
  kind: 'run' | 'reminder' | 'measure'
}

/** A kind of change: the files that make it (globs), and the checks it needs. */
interface Row {
  id: string
  /** What this kind of change is, for the plan. */
  name: string
  patterns: string[]
  /** Real paths this row is meant to catch; the test checks each exists and matches. */
  examples: string[]
  /** Whether a change to a test file alone counts (only for rows about tests or code as a whole). */
  includeTests?: boolean
}

const TEST_FILE = '**/*.test.{ts,tsx,mjs}'

/** The matrix (CLAUDE.md, Commands). Checks for each row are in plan(), which needs the files. */
export const ROWS: Row[] = [
  {
    id: 'code',
    name: 'any code change',
    patterns: ['**/*.{ts,tsx,mjs,js,css,html,json,jsonc,sql}', 'public/_headers'],
    examples: ['src/App.tsx', 'worker/lib/api.ts', 'src/styles/editor.css', 'migrations/0001_init.sql', 'package.json'],
    includeTests: true,
  },
  {
    id: 'typing',
    name: 'the typing screen or editor',
    // What renders or runs on every keystroke (CLAUDE.md, Performance; scripts/visual/README.md).
    patterns: [
      'src/App.tsx',
      'src/blocks/**',
      'src/components/CodeView.tsx',
      'src/components/SuggestBox.tsx',
      'src/components/ServiceStatus.tsx',
      'src/hooks/useTypingTest*',
      'src/hooks/useStableCallback.ts',
      'src/hooks/usePageFocus.ts',
      'src/lib/engine.ts',
      'src/lib/typing.ts',
      'src/lib/suggest.ts',
      'src/lib/keys.ts',
      'src/lib/tokenize.ts',
      'src/lib/renderMark.tsx',
      'src/styles/editor.css',
    ],
    examples: ['src/App.tsx', 'src/blocks/Header.tsx', 'src/blocks/SettingsBar.tsx', 'src/hooks/useTypingTest.ts', 'src/styles/editor.css'],
  },
  {
    id: 'restyle',
    name: 'the editor’s styles or rendering',
    patterns: ['src/styles/editor.css', 'src/components/CodeView.tsx'],
    examples: ['src/styles/editor.css', 'src/components/CodeView.tsx'],
  },
  {
    id: 'screen',
    name: 'a screen or component',
    patterns: [
      'src/components/**',
      'src/blocks/**',
      'src/styles/**',
      'src/App.tsx',
      'src/admin/**',
      // Pages written by the build: the language pages, policies and About.
      'scripts/build-pages.mjs',
      'src/seo/policies.ts',
      'src/seo/site.ts',
      // Which keys a focused control keeps (check:controls drives them).
      'src/lib/keyTarget.ts',
      'src/lib/shortcuts.ts',
      // Views, addresses and the hooks behind screens.
      'src/routes.ts',
      'src/lib/navigate.ts',
      'src/hooks/**',
      'src/gallery/**',
    ],
    examples: [
      'src/components/Results.tsx',
      'src/components/ui/button.tsx',
      'src/admin/Admin.tsx',
      'scripts/build-pages.mjs',
      'src/styles/base.css',
      'src/routes.ts',
      'src/lib/navigate.ts',
      'src/hooks/useSubmission.ts',
      'src/gallery/sections/editor.tsx',
      'src/seo/site.ts',
    ],
  },
  {
    id: 'replay',
    name: 'the engine, typing or replay',
    // What a recorded run replays through (ENGINE_VERSION, src/lib/runcore.ts).
    patterns: ['src/lib/{runcore,engine,typing,runlog,replay,suggest,pairs}.ts'],
    examples: ['src/lib/runcore.ts', 'src/lib/engine.ts', 'src/lib/typing.ts', 'src/lib/runlog.ts', 'src/lib/replay.ts', 'src/lib/suggest.ts', 'src/lib/pairs.ts'],
  },
  {
    id: 'build',
    name: 'the build, or how scripts and styles load',
    patterns: [
      'index.html',
      'admin.html',
      'vite*.config.ts',
      // The site's pages and headers, and the single-page artifact (build-languages.mjs is the language row's).
      'scripts/build-pages.mjs',
      'scripts/build-page.mjs',
      'scripts/size-budget.mjs',
      'scripts/react-aria-styles.mjs',
      'public/_headers',
      'src/main.tsx',
      'src/admin/main.tsx',
      'src/lib/fonts.ts',
      'package.json',
      'package-lock.json',
      'wrangler.jsonc',
    ],
    examples: ['index.html', 'vite.config.ts', 'vite.admin.config.ts', 'scripts/build-pages.mjs', 'public/_headers', 'src/main.tsx'],
  },
  {
    id: 'theme',
    name: 'a theme',
    patterns: ['src/themes/**', 'src/design/**'],
    examples: ['src/themes/themes.css', 'src/themes/index.ts', 'src/design/primitives.css'],
  },
  {
    id: 'language',
    name: 'a language',
    patterns: ['src/languages/**', 'docs/languages.md', 'scripts/build-languages.mjs'],
    examples: ['src/languages/python/index.ts', 'src/languages/python/snippets.txt', 'src/languages/catalog.ts', 'docs/languages.md', 'scripts/build-languages.mjs'],
  },
  {
    id: 'server',
    name: 'the server',
    patterns: ['worker/**', 'migrations/**', 'src/lib/apiTypes.ts'],
    examples: ['worker/lib/api.ts', 'worker/index.ts', 'migrations/0001_init.sql', 'src/lib/apiTypes.ts'],
  },
]

/** The test that every path and npm script CLAUDE.md, the docs and the skills name exists. */
const CLAUDE_MD_TEST = 'src/test/claude-md.test.ts'

/**
 * Tests that read files instead of importing them, which `vitest related`
 * can't find from the changed files: each with the files it reads.
 */
export const FILE_READERS: { patterns: string[]; tests: string[] }[] = [
  { patterns: ['src/**/*.{ts,tsx,css}', 'scripts/build-pages.mjs'], tests: ['src/styles/tailwind.test.ts'] },
  { patterns: ['src/**/*.css'], tests: ['src/themes/themes.test.ts', 'src/design/primitives.test.ts'] },
  { patterns: ['src/design/sources/**'], tests: ['src/design/primitives.test.ts'] },
  { patterns: ['src/components/**', 'src/gallery/**'], tests: ['src/components/ui/ui.test.ts', 'src/gallery/coverage.test.ts'] },
  { patterns: ['src/**/*.{ts,tsx}'], tests: ['src/languages/catalog.test.ts'] },
  { patterns: ['src/languages/*.test.ts'], tests: ['src/languages/conformance.test.ts'] },
  // A language's snippets are text loaded with ?raw, which `vitest related` can't trace: run the
  // language tests (the conformance suite, spec, catalog) for any change in a language's folder.
  { patterns: ['src/languages/*/**'], tests: ['src/languages'] },
  { patterns: ['docs/languages.md'], tests: ['src/languages/spec.test.ts'] },
  { patterns: ['index.html', '*.html'], tests: ['src/seo/site.test.ts', 'src/themes/storage.test.ts'] },
  { patterns: ['worker/**'], tests: ['worker/lib/imports.test.ts'] },
  // The pre-push hook, which nothing imports: its test runs it.
  { patterns: ['.githooks/**'], tests: ['scripts/pre-push.test.ts'] },
  // The npm scripts and paths that CLAUDE.md, the docs and the skills name.
  { patterns: ['CLAUDE.md', 'README.md', 'package.json', 'docs/**/*.md', '.claude/skills/**/*.md', 'scripts/**/*.md'], tests: [CLAUDE_MD_TEST] },
]

const matches = (path: string, patterns: string[]) => patterns.some((p) => matchesGlob(path, p))

/** The changed files a row is about. */
export function rowFiles(row: Row, changed: Changed[]): string[] {
  return changed.filter((c) => matches(c.path, row.patterns) && (row.includeTests || !matchesGlob(c.path, TEST_FILE))).map((c) => c.path)
}

/** Files `vitest related` can trace: modules that still exist. */
const MODULE = '**/*.{ts,tsx,mjs,js}'
/** The browser test that fails if anything but the editor and status bar renders while typing. */
const RENDER_TEST = 'src/typing-renders.browser.test.tsx'
/** Past this many changed modules, the related tests are nearly all of them: run every test instead. */
const MAX_RELATED = 40

/** "a, b, c (+4 more)". */
const list = (files: string[], max = 3) => files.slice(0, max).join(', ') + (files.length > max ? ` (+${files.length - max} more)` : '')

/**
 * The theme ids a change to the themes touches, for check:a11y --themes, or
 * 'all' when it can't tell. `diffs` maps a file to its changed lines (the
 * line numbers in today's file, and the text of added and removed lines).
 */
export function changedThemes(files: string[], diffs: Record<string, ThemeDiff>, read: (path: string) => string = (p) => readFileSync(p, 'utf8')): string[] | 'all' {
  const ids = new Set<string>()
  for (const file of files) {
    const diff = diffs[file]
    if (file === 'src/themes/themes.css' && diff) {
      const owners = blockOwners(read(file))
      for (const line of diff.lines) {
        const owner = owners[line - 1]
        if (owner === 'all') return 'all'
        owner?.forEach((id) => ids.add(id))
      }
    } else if (file === 'src/design/primitives.css' && diff) {
      for (const text of diff.text) {
        const name = text.match(/^\s*--([a-z0-9-]+)\s*:/)?.[1]
        if (!name) {
          if (/^\s*(\/\*|\*|$)/.test(text)) continue // a comment or blank line
          return 'all'
        }
        // The longest family that prefixes it (primer-dark before a hypothetical primer).
        const family = [...FAMILIES].sort((a, b) => b.length - a.length).find((f) => name.startsWith(`${f}-`))
        if (!family) return 'all' // a scale (text, radius, duration…), used by every theme
        THEMES.filter((t) => t.family === family && t.id !== SYSTEM_THEME).forEach((t) => ids.add(t.id))
      }
    } else if (!matchesGlob(file, TEST_FILE)) return 'all'
  }
  return [...ids]
}

interface ThemeDiff {
  /** Line numbers in today's file that changed (for a removal, the line it was removed before). */
  lines: number[]
  /** The text of every added or removed line. */
  text: string[]
}

/**
 * For each line of themes.css, the themes whose block it's in: undefined for
 * a comment or blank line outside any block, 'all' for anything else that
 * isn't one theme's (@property, the :root transition, a selector shared by
 * several). The System dark block (in @media) counts as Syntype Dark's, which
 * it equals (rule T1).
 */
export function blockOwners(css: string): (string[] | 'all' | undefined)[] {
  type Owner = string[] | 'all'
  const owners: (Owner | undefined)[] = []
  /** Open blocks, innermost last; an @media block is 'media'. */
  const stack: (Owner | 'media')[] = []
  /** Lines since the last brace: the next block's selector, with any comments. */
  let pending = ''
  const ownerNow = () => stack.findLast((o) => o !== 'media') as Owner | undefined
  for (const line of css.split('\n')) {
    let owner = ownerNow()
    let since = 0
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '{') {
        const selector = (pending + line.slice(since, i)).replace(/\/\*[\s\S]*?\*\//g, '').trim()
        if (selector.startsWith('@media')) stack.push('media')
        else {
          const ids = [...selector.matchAll(/data-syntype-theme="([^"]+)"/g)].map((m) => m[1])
          stack.push(ids.length ? ids : /:root:not\(\[data-theme="light"\]\)/.test(selector) ? ['dark'] : 'all')
          owner ??= ownerNow()
        }
      } else if (line[i] !== '}') continue
      else stack.pop()
      pending = ''
      since = i + 1
    }
    pending += `${line.slice(since)}\n`
    owners.push(owner ?? (/^\s*(\/\*|\*|$)/.test(line) ? undefined : 'all'))
  }
  return owners
}

/** The environment for a check: ours without NODE_ENV, which Vite (running this script) sets to development, so a build would bundle React's development runtime. */
export function childEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const { NODE_ENV: _, ...rest } = env
  return rest
}

/** A command line as a person would type it: arguments quoted where a shell would need it. */
export const shown = (argv: string[]) => argv.map((a) => (/^[\w@%+=:,./-]+$/.test(a) ? a : `'${a.replace(/'/g, `'\\''`)}'`)).join(' ')

/** The checks for these changed files, in the order --run runs them. */
export function plan(changed: Changed[], diffs: Record<string, ThemeDiff> = {}): Check[] {
  const hit = Object.fromEntries(ROWS.map((r) => [r.id, rowFiles(r, changed)])) as Record<string, string[]>
  const present = changed.filter((c) => c.status !== 'D').map((c) => c.path)
  const checks: Check[] = []
  /** A check --run runs: a program and its arguments, never through a shell (paths can hold anything). */
  const run = (argv: string[], why: string, files: string[]) => checks.push({ command: shown(argv), argv, why, files, kind: 'run' })
  /** A reminder or a measurement: printed only. */
  const note = (text: string, why: string, files: string[], kind: 'reminder' | 'measure') => checks.push({ command: text, why, files, kind })

  // A changed lockfile (a merge that brought packages, say) means node_modules may not match it, and
  // tsc and the tests then fail on what's missing: the first thing to do, so the first reminder.
  const lockfile = changed.filter((c) => c.path === 'package-lock.json' && c.status !== 'D').map((c) => c.path)
  if (lockfile.length) note('Run npm install before the checks above: package-lock.json changed, so node_modules may not match it.', 'the lockfile', lockfile, 'reminder')

  // Quick checks first: types, lint, unused code, tests.
  let everyTest = false
  if (hit.code.length) {
    run(['npx', 'tsc', '-b'], 'any code change: types', hit.code)
    run(['npm', 'run', 'lint'], 'any code change: lint', hit.code)
    run(['npm', 'run', 'check:unused'], 'any code change: no unused files, exports or dependencies (knip)', hit.code)
    const modules = present.filter((p) => matchesGlob(p, MODULE))
    everyTest = modules.length > MAX_RELATED
    if (everyTest) run(['npx', 'vitest', 'run'], `any code change: every test (over ${MAX_RELATED} modules changed)`, modules)
    else if (modules.length) run(['npx', 'vitest', 'related', '--run', ...modules], 'any code change: the tests that import what changed', modules)
  }
  const readers = new Map<string, string[]>()
  const deleted = changed.filter((c) => c.status === 'D').map((c) => c.path)
  for (const r of FILE_READERS) {
    const files = changed.map((c) => c.path).filter((p) => matches(p, r.patterns))
    for (const t of files.length ? r.tests : []) readers.set(t, [...(readers.get(t) ?? []), ...files])
  }
  // A deleted or renamed file may be one CLAUDE.md or a skill names.
  if (deleted.length) readers.set(CLAUDE_MD_TEST, [...(readers.get(CLAUDE_MD_TEST) ?? []), ...deleted])
  if (readers.size && !everyTest) {
    const files = [...new Set([...readers.values()].flat())]
    run(['npx', 'vitest', 'run', ...readers.keys()], 'tests that read the changed files rather than import them', files)
  }
  if (hit.typing.length && !everyTest) run(['npx', 'vitest', 'run', RENDER_TEST], 'the typing screen: only the editor and status bar render while typing', hit.typing)
  if (hit.server.length) {
    if (!everyTest) run(['npx', 'vitest', 'run', 'worker'], 'the server: the API tests', hit.server)
    const migrations = hit.server.filter((f) => f.startsWith('migrations/'))
    if (migrations.length)
      note('A schema change is expand first, contract one deploy later: old code must work on the new schema (CLAUDE.md, Leaderboard).', 'a migration', migrations, 'reminder')
  }
  if (hit.replay.length)
    note(
      'If this could replay a recorded run differently: bump ENGINE_VERSION (src/lib/runcore.ts), keep the old behaviour behind the old version in engineOptions, and add a golden log with npm run record:golden. The golden test runs among the related tests above.',
      'the engine, typing or replay',
      hit.replay,
      'reminder',
    )
  if (hit.language.length) {
    run(['npm', 'run', 'build:languages'], 'a language: rebuild the Languages page (its rules and snippets are checked by the conformance tests above)', hit.language)
    note('Republish the Languages artifact from dist-languages/index.html (CLAUDE.md, Working in this repo).', 'a language', hit.language, 'reminder')
    const added = changed.filter((c) => /^src\/languages\/[^/]+\/meta\.ts$/.test(c.path) && (c.status === 'A' || c.status === '?')).map((c) => c.path)
    if (added.length) note('A new language: re-render the link preview image, node scripts/og-image.mjs.', 'a new language', added, 'reminder')
  }
  if (hit.build.length) run(['npm', 'run', 'build'], 'the build: it fails over the first-load size budget', hit.build)

  // Last, alone: the page checks, on one build and server (CSP, controls, then accessibility).
  // Light and Dark for a screen or the build; the changed themes for a theme. Never every theme:
  // the T6 pairs test (src/themes/themes.test.ts) already checks every theme's colours.
  const pages = [...new Set([...hit.screen, ...hit.build, ...hit.theme])]
  if (pages.length) {
    const themes = hit.theme.length ? changedThemes(hit.theme, diffs) : []
    const known = themes === 'all' ? [] : themes
    const ids = [...new Set([...(hit.screen.length || hit.build.length || themes === 'all' ? ['light', 'dark'] : []), ...known])]
    const why = [
      hit.screen.length && 'a screen',
      hit.build.length && 'the build',
      hit.theme.length &&
        (themes === 'all' ? 'a change shared by every theme (Light and Dark here; the T6 pairs test covers the rest)' : `a theme (${known.join(', ') || 'none named'})`),
    ]
      .filter(Boolean)
      .join('; ')
    const flags = ids.length && ids.join() !== 'light,dark' ? ['--', '--themes', ids.join(',')] : []
    run(['npm', 'run', 'check:pages', ...flags], `${why}: CSP, controls, then accessibility`, pages)
  }
  if (hit.screen.length) note('Run the review-screen skill on the changed screens (CLAUDE.md, Design system).', 'a screen or component', hit.screen, 'reminder')

  // Measurements: answers to a question, not checks. Listed with when to take them; --run never runs them.
  if (hit.restyle.length) note('npm run measure:restyle', 'before and after an editor CSS or CodeView change: what one keystroke restyles', hit.restyle, 'measure')
  if (hit.typing.length)
    note(
      'npm run measure:renders',
      'when a typing-screen change might add React work per key: time per region in the profiling build (which regions render is a test in verify)',
      hit.typing,
      'measure',
    )
  if (hit.theme.length) note('npm run measure:contrast', 'when a theme is added or its colours change: WCAG contrast of every role pair', hit.theme, 'measure')
  if (hit.build.length) note('npm run measure:bundle', 'when the build’s first load is within about 3 KB of its budget: what’s inside each bundle', hit.build, 'measure')
  if (hit.screen.length || hit.theme.length)
    note('npm run check:visual', 'for design-system or theme rounds only: screenshots of every state and theme', [...hit.screen, ...hit.theme], 'measure')
  return checks
}

// ——— Git ———

const git = (args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd()

/** Files changed since the point this branch left `base`, committed or not, untracked included. */
function changedSince(base: string): { mergeBase: string; changed: Changed[] } {
  const mergeBase = git(['merge-base', base, 'HEAD'])
  const changed = new Map<string, string>()
  for (const line of git(['diff', '--name-status', '-M', mergeBase]).split('\n').filter(Boolean)) {
    const [status, ...paths] = line.split('\t')
    // A rename names both paths: the old one counts as deleted.
    if (paths.length === 2) changed.set(paths[0], 'D')
    changed.set(paths.at(-1)!, status[0])
  }
  for (const path of git(['ls-files', '--others', '--exclude-standard']).split('\n').filter(Boolean)) changed.set(path, '?')
  return { mergeBase, changed: [...changed].map(([path, status]) => ({ path, status })).sort((a, b) => a.path.localeCompare(b.path)) }
}

/** The changed lines of a file since `mergeBase` (all of it if it's new). */
function themeDiff(mergeBase: string, file: string, untracked: boolean): ThemeDiff {
  if (untracked || !existsSync(file)) {
    const text = existsSync(file) ? readFileSync(file, 'utf8').split('\n') : []
    return { lines: text.map((_, i) => i + 1), text }
  }
  return parseDiff(git(['diff', '-U0', mergeBase, '--', file]))
}

/** Changed line numbers and text from a `git diff -U0`. */
export function parseDiff(diff: string): ThemeDiff {
  const lines: number[] = []
  const text: string[] = []
  for (const line of diff.split('\n')) {
    const hunk = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/)
    if (hunk) {
      const start = Number(hunk[1])
      const count = hunk[2] === undefined ? 1 : Number(hunk[2])
      if (count === 0) lines.push(Math.max(start, 1))
      for (let i = 0; i < count; i++) lines.push(start + i)
    } else if (/^[+-](?![+-]{2} )/.test(line)) text.push(line.slice(1))
  }
  return { lines, text }
}

// ——— The command ———

const HELP = `npm run check:changed [-- --base <ref>] [--run]

Picks the checks a change needs from the files changed since <ref> (default
origin/main; committed, staged, unstaged and untracked), and prints the plan:
each check, why, and the files behind it.
  --base <ref>  compare with this git ref (from where this branch left it)
  --run         run the checks in order, stopping at the first failure
  --help        this text
Measurements are listed apart, with when to take them; --run never runs them.
Before any push to main, npm run verify, whatever this says.`

function main() {
  const args = process.argv.slice(2)
  if (args.includes('--help')) return console.log(HELP)
  const at = args.indexOf('--base')
  const base = at >= 0 ? args[at + 1] : 'origin/main'
  if (!base || base.startsWith('--')) throw new Error('--base needs a git ref: --base origin/main')
  const run = args.includes('--run')

  const { mergeBase, changed } = changedSince(base)
  const themeFiles = ['src/themes/themes.css', 'src/design/primitives.css']
  const diffs = Object.fromEntries(changed.filter((c) => themeFiles.includes(c.path)).map((c) => [c.path, themeDiff(mergeBase, c.path, c.status === '?')]))
  const checks = plan(changed, diffs)
  const runs = checks.filter((c) => c.kind === 'run')
  const reminders = checks.filter((c) => c.kind === 'reminder')

  console.log(`${changed.length} files changed since ${base} (from ${mergeBase.slice(0, 7)}, uncommitted and untracked included).`)
  if (!changed.length) return console.log('Nothing to check.')
  console.log('\nChecks, in the order --run runs them:')
  runs.forEach((c, i) => console.log(`${String(i + 1).padStart(3)}. ${c.command}\n       ${c.why}: ${list(c.files)}`))
  if (reminders.length) {
    console.log('\nBy hand:')
    reminders.forEach((c) => console.log(`  - ${c.command}\n      ${c.why}: ${list(c.files)}`))
  }
  const measures = checks.filter((c) => c.kind === 'measure')
  if (measures.length) {
    console.log('\nMeasure, when the question comes up (--run never runs these):')
    measures.forEach((c) => console.log(`  - ${c.command}\n      ${c.why}`))
  }
  console.log('\nBefore any push to main: npm run verify (never skipped).')
  if (!run) return console.log(runs.length ? '\nRun them with: npm run check:changed -- --run' : '')

  const results: { command: string; argv: string[]; status: 'passed' | 'failed' | 'not run'; seconds?: number }[] = runs.map((c) => ({
    command: c.command,
    argv: c.argv!,
    status: 'not run',
  }))
  for (const r of results) {
    console.log(`\n▶ ${r.command}`)
    const started = Date.now()
    const done = spawnSync(r.argv[0], r.argv.slice(1), { stdio: 'inherit', env: childEnv(process.env) })
    r.seconds = Math.round((Date.now() - started) / 1000)
    r.status = done.status === 0 ? 'passed' : 'failed'
    if (r.status === 'failed') break
  }
  console.log('\nSummary:')
  for (const r of results) console.log(`  ${r.status.padEnd(7)} ${r.seconds === undefined ? '    ' : `${String(r.seconds).padStart(3)}s`}  ${r.command}`)
  const failed = results.find((r) => r.status === 'failed')
  if (failed) {
    console.log(`\nStopped at the first failure: ${failed.command}. Fix it, then run check:changed -- --run again.`)
    process.exitCode = 1
  } else console.log('\nAll passed.' + (reminders.length ? ' Still to do by hand: the list above.' : ''))
}

if (!process.env.VITEST) main()
