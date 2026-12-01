/**
 * Names in the repo's Markdown still point at something, so a rename can't
 * leave CLAUDE.md, a doc or a skill pointing at nothing.
 *
 * - Every `npm run <name>` in CLAUDE.md, README.md, docs/, our skills
 *   (.claude/skills/) and the scripts' READMEs is a script in package.json.
 * - Every file or folder CLAUDE.md and our skills name in backticks exists. A
 *   path is a backticked word with a slash (`src/lib/engine.ts`, `src/admin/`),
 *   a bare file name (`catalog.test.ts`, found anywhere in the repo), or the
 *   script of a `node …` command. Globs, CSS variables, URLs, classes, git refs
 *   and code are skipped, and so are paths git ignores (build output, local
 *   state), which exist only once something has run.
 *
 * A bare name may match several files (`index.ts`, `meta.ts`: CLAUDE.md
 * means "the language's own"), so one match is enough.
 *
 * In docs/ and README.md, only paths rooted at one of the repo's top-level
 * folders (ROOTS: `src/…`, `worker/…`) are checked. The rest name files
 * relative to a folder the text has just named (`ui/button.tsx` in
 * docs/design-system.md) or other projects' paths (Go's `net/http`), about
 * forty on 1 Dec 2026, which the heuristic can't tell from a stale path. A
 * doc recording a retired script or file goes in EXCEPTIONS, with its reason.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { describe, expect, it } from 'vitest'

/** File names CLAUDE.md mentions that aren't files of ours: VS Code's, snippet names, build output. */
const NOT_OURS = new Set(['language-configuration.json', 'debounce.js', 'server.js', 'robots.txt', 'sitemap.xml'])
const EXTENSION = /\.(ts|tsx|mjs|js|css|md|json|jsonc|yml|yaml|html|sql|txt|xml)$/

/** The repo paths a backticked word names: none for anything that isn't a path. */
function pathsIn(word: string): string[] {
  const node = word.match(/^node (\S+)/)
  if (node) return [node[1]]
  // Commands, code and prose: spaces, quotes, calls, globs and placeholders.
  if (/[\s"'()*<>…=:,[\]]/.test(word)) return []
  // URL paths (/python), CSS variables and flags (--bg), packages (@playwright/test), classes (bg-overlay/45).
  if (/^[/@-]/.test(word) || /\/\d+$/.test(word)) return []
  // Git refs (origin/main).
  if (word.startsWith('origin/')) return []
  // Build output, which exists only after a build.
  if (/^(dist[^/]*|\.visual)\//.test(word)) return []
  if (word.includes('/')) return [word]
  return EXTENSION.test(word) && !NOT_OURS.has(word) ? [word] : []
}

/**
 * The repo's files: tracked, and new ones not yet added (but not ignored), so a
 * path counts only if it's part of the repo, not just present on this machine.
 */
const FILES = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter(Boolean)
/** A file by its path, a folder by a file under it, a bare name by any file with that name. */
const exists = (path: string) =>
  path.includes('/') ? FILES.some((f) => f === path || f.startsWith(path.endsWith('/') ? path : `${path}/`)) : FILES.some((f) => basename(f) === path)

/**
 * Of these paths, the ones git ignores: the repo's .gitignore files (and
 * .git/info/exclude, which is this machine's), not the user's global excludes.
 * It only ever skips paths, so a local rule can hide a stale path here, never
 * fail the test.
 */
function ignored(paths: string[]): Set<string> {
  try {
    return new Set(
      execFileSync('git', ['-c', 'core.excludesFile=', 'check-ignore', '--no-index', '--stdin'], { input: paths.join('\n'), encoding: 'utf8' })
        .split('\n')
        .filter(Boolean),
    )
  } catch (e) {
    // Exit status 1: none of them is ignored.
    if ((e as { status?: number }).status === 1) return new Set()
    throw e
  }
}

const SCRIPTS = Object.keys((JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }).scripts)
const markdown = (prefix: string) => FILES.filter((f) => f.startsWith(prefix) && f.endsWith('.md'))

/** Installed from upstream (`npx shadcn` docs): it names shadcn's projects' files, not ours. */
const THIRD_PARTY_SKILLS = '.claude/skills/shadcn/'
const SKILLS = markdown('.claude/skills/').filter((f) => !f.startsWith(THIRD_PARTY_SKILLS))

/** Where `npm run` names must be scripts. */
const SCRIPT_NAMES_IN = ['CLAUDE.md', 'README.md', ...markdown('docs/'), ...SKILLS, ...markdown('scripts/')]
/** Where backticked paths must exist. */
const PATHS_IN = ['CLAUDE.md', ...SKILLS]
/** Where only paths under one of ROOTS must exist. */
const ROOTED_PATHS_IN = ['README.md', ...markdown('docs/')]
/** The repo's top-level folders, whose paths the docs name in full. */
const ROOTS = ['src/', 'scripts/', 'worker/', 'docs/', '.claude/skills/', 'migrations/', 'public/', '.githooks/', '.github/']
const rootedPathsIn = (word: string) => pathsIn(word).filter((p) => ROOTS.some((root) => p.startsWith(root)))

/**
 * Names a file may mention though they aren't in the repo or package.json:
 * history ("retired on …") or something made at run time. Each is
 * `<file>: <name>` with its reason. Keep it small: a stale name is fixed, not
 * listed here.
 */
const EXCEPTIONS = new Map<string, string>([['.claude/skills/release/cleanup.md: .claude/worktrees/', 'agents’ worktrees, made at run time and not part of the repo']])
const allowed = (file: string, name: string) => EXCEPTIONS.has(`${file}: ${name}`)

/** Each name in a file's text, with its line. */
function named(file: string, pattern: RegExp, names: (match: string) => string[]) {
  const found: { file: string; line: number; name: string }[] = []
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((text, i) => {
      for (const m of text.matchAll(pattern)) for (const name of names(m[1])) if (!allowed(file, name)) found.push({ file, line: i + 1, name })
    })
  return found
}

describe('npm scripts named in Markdown', () => {
  const found = SCRIPT_NAMES_IN.flatMap((file) => named(file, /npm run ([\w:-]+)/g, (name) => [name]))

  it('finds them in CLAUDE.md, the docs and the skills', () => {
    expect(found.filter((f) => f.file === 'CLAUDE.md').map((f) => f.name)).toContain('verify')
    expect(found.some((f) => f.file.startsWith('docs/'))).toBe(true)
    expect(found.some((f) => f.file.startsWith('.claude/skills/'))).toBe(true)
  })

  it.each(found.map((f) => [`${f.file}:${f.line}`, f.name]))('%s: npm run %s is a script', (_, name) => {
    expect(SCRIPTS).toContain(name)
  })
})

describe('paths named in CLAUDE.md, the skills and the docs', () => {
  const all = [...PATHS_IN.flatMap((file) => named(file, /`([^`\n]+)`/g, pathsIn)), ...ROOTED_PATHS_IN.flatMap((file) => named(file, /`([^`\n]+)`/g, rootedPathsIn))]
  const skip = ignored([...new Set(all.map((f) => f.name))])
  const found = all.filter((f) => !skip.has(f.name))

  it('finds the paths', () => {
    // A sanity check on the heuristic: CLAUDE.md and the skills point to dozens of files.
    expect(found.filter((f) => f.file === 'CLAUDE.md').length).toBeGreaterThan(20)
    expect(found.filter((f) => f.file.startsWith('.claude/skills/')).length).toBeGreaterThan(20)
    expect(found.filter((f) => f.file.startsWith('docs/') || f.file === 'README.md').length).toBeGreaterThan(50)
  })

  it.each(found.map((f) => [`${f.file}:${f.line}`, f.name]))('%s: %s exists', (_, path) => {
    expect(exists(path)).toBe(true)
  })

  it('lists only exceptions still mentioned', () => {
    for (const key of EXCEPTIONS.keys()) {
      const [file, name] = key.split(': ')
      expect(readFileSync(file, 'utf8'), key).toContain(name)
    }
  })
})

describe('pathsIn', () => {
  it.each([
    ['src/lib/engine.ts', ['src/lib/engine.ts']],
    ['src/admin/', ['src/admin/']],
    ['catalog.test.ts', ['catalog.test.ts']],
    ['node scripts/og-image.mjs', ['scripts/og-image.mjs']],
  ])('reads %s as a path', (word, paths) => {
    expect(pathsIn(word)).toEqual(paths)
  })

  it.each([
    'npm run build',
    'src/languages/conformance.*.test.ts',
    '--input-border',
    '--onedark-…',
    '/api/admin/*',
    '/python',
    '@playwright/test',
    'bg-overlay/45',
    'color-mix(in srgb, var(--overlay) 45%, transparent)',
    'dist/python.html',
    '.visual/dist-profile',
    'origin/main',
    'useSetting',
    'debounce.js',
    '[data-syntype-theme="<id>"]',
  ])('skips %s', (word) => {
    expect(pathsIn(word)).toEqual([])
  })

  it('reads only rooted paths in the docs', () => {
    expect(rootedPathsIn('src/components/ui/button.tsx')).toEqual(['src/components/ui/button.tsx'])
    expect(rootedPathsIn('.githooks/pre-push')).toEqual(['.githooks/pre-push'])
    expect(rootedPathsIn('ui/button.tsx')).toEqual([])
    expect(rootedPathsIn('net/http')).toEqual([])
    expect(rootedPathsIn('index.json')).toEqual([])
  })

  it('leaves out what git ignores', () => {
    expect([...ignored(['.wrangler/state', '.visual/pre-push/', 'src/lib/engine.ts'])].sort()).toEqual(['.visual/pre-push/', '.wrangler/state'])
    expect(ignored(['src/lib/engine.ts'])).toEqual(new Set())
  })
})
