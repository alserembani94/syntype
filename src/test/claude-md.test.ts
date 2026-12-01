/**
 * Every file or folder CLAUDE.md names in backticks exists, so a rename can't
 * leave it pointing at nothing. A path is a backticked word with a slash
 * (`src/lib/engine.ts`, `src/admin/`), a bare file name (`catalog.test.ts`,
 * found anywhere in the repo), or the script of a `node …` command. Globs,
 * CSS variables, URLs, classes and code are skipped. And every
 * `npm run <name>` it names is a script in package.json.
 *
 * A bare name may match several files (`index.ts`, `meta.ts`: CLAUDE.md
 * means "the language's own"), so one match is enough.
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

const claudeMd = readFileSync('CLAUDE.md', 'utf8')

describe('npm scripts in CLAUDE.md', () => {
  const scripts = Object.keys((JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }).scripts)
  const named = [...new Set([...claudeMd.matchAll(/npm run ([\w:-]+)/g)].map((m) => m[1]))]

  it('finds them', () => {
    expect(named).toContain('verify')
  })

  it.each(named)('npm run %s is a script', (name) => {
    expect(scripts).toContain(name)
  })
})

describe('paths in CLAUDE.md', () => {
  const words = [...claudeMd.matchAll(/`([^`\n]+)`/g)].map((m) => m[1])
  const paths = [...new Set(words.flatMap(pathsIn))]

  it('finds the paths', () => {
    // A sanity check on the heuristic: CLAUDE.md points to dozens of files.
    expect(paths.length).toBeGreaterThan(20)
  })

  it.each(paths)('%s exists', (path) => {
    expect(exists(path)).toBe(true)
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
    'useSetting',
    'debounce.js',
    '[data-syntype-theme="<id>"]',
  ])('skips %s', (word) => {
    expect(pathsIn(word)).toEqual([])
  })
})
