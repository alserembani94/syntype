/**
 * What the Worker bundles from the game: only the modules it shares on
 * purpose (the typing engine and run logs it replays with, the snippet data
 * files' shapes, the API's types). Anything else from src/ is a mistake that
 * grows the Worker, and src/languages in particular would bundle every
 * language's snippets and rules: the server reads snippets from the data files
 * (src/lib/snippetfiles.ts) instead. Walks the Worker's imports from its entry,
 * as the bundler does, leaving out type-only imports, which bundle nothing.
 * (Read with patterns rather than a parser: the TypeScript installed is the
 * native compiler, which has no JavaScript API.)
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const ENTRY = resolve(ROOT, 'worker/index.ts')

/** The src/ modules the Worker may bundle. Add one only when the server really shares its code with the game. */
const ALLOWED = [
  'src/lib/aids.ts',
  'src/lib/apiTypes.ts',
  'src/lib/engine.ts',
  'src/lib/nameRules.ts',
  'src/lib/pairs.ts',
  'src/lib/runcore.ts',
  'src/lib/snippetfiles.ts',
  'src/lib/stats.ts',
  'src/lib/suggest.ts',
  // Settings defaults (settingsOf, word characters) the server replays with; types and defaults only, no language's data.
  'src/languages/types.ts',
  'src/lib/tokenize.ts',
  'src/lib/typing.ts',
]
/** Packages the Worker may bundle: none so far, it runs on the platform's own APIs. */
const ALLOWED_PACKAGES: string[] = []

/** An import or re-export with `from`: its keyword, `type` if the whole statement is type-only, its bindings and its specifier. */
const FROM = /^(import|export)\s+(type\s+)?(\{[^}]*\}|\*(?:\s+as\s+\w+)?|\w+(?:\s*,\s*(?:\{[^}]*\}|\*\s+as\s+\w+))?)\s+from\s+['"]([^'"]+)['"]/gm
/** `import './x'`, for its side effects. */
const BARE = /^import\s+['"]([^'"]+)['"]/gm
const DYNAMIC = /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g

/** The specifiers a file imports at run time: not `import type`, nor braces of types only, which bundle nothing. */
function runtimeImports(file: string): string[] {
  const code = readFileSync(file, 'utf8')
  const found: string[] = []
  for (const [, , typeOnly, bindings, spec] of code.matchAll(FROM)) {
    const names = bindings.startsWith('{')
      ? bindings
          .slice(1, -1)
          .split(',')
          .map((n) => n.trim())
          .filter(Boolean)
      : null
    if (typeOnly || (names && names.length > 0 && names.every((n) => n.startsWith('type ')))) continue
    found.push(spec)
  }
  for (const [, spec] of code.matchAll(BARE)) found.push(spec)
  for (const [, spec] of code.matchAll(DYNAMIC)) found.push(spec)
  return found
}

function resolveFrom(file: string, spec: string): string {
  const base = resolve(dirname(file), spec)
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`]) {
    if (/\.(tsx?|json)$/.test(candidate) && existsSync(candidate)) return candidate
  }
  throw new Error(`Can't resolve ${spec} from ${relative(ROOT, file)}`)
}

/** Every module the Worker bundles, and the packages it imports. */
function bundled() {
  const files = new Set<string>()
  const packages = new Set<string>()
  const walk = (file: string) => {
    if (files.has(file)) return
    files.add(file)
    for (const spec of runtimeImports(file)) {
      if (spec.startsWith('.')) walk(resolveFrom(file, spec))
      else packages.add(spec)
    }
  }
  walk(ENTRY)
  return { files: [...files].map((f) => relative(ROOT, f)).sort(), packages: [...packages].sort() }
}

describe('the Worker’s imports', () => {
  const { files, packages } = bundled()

  it('bundle only the allowed modules from src/', () => {
    const fromSrc = files.filter((f) => f.startsWith('src/'))
    expect(
      fromSrc.filter((f) => !ALLOWED.includes(f)),
      'modules from src/ the Worker should not bundle',
    ).toEqual([])
    // No language's own folder: its rules and snippets reach the server only through the data files.
    expect(fromSrc.filter((f) => /^src\/languages\/[^/]+\//.test(f))).toEqual([])
  })

  it('bundle only the allowed packages', () => {
    expect(packages.filter((p) => !ALLOWED_PACKAGES.includes(p))).toEqual([])
  })

  it('stay inside the repository’s worker/ and src/', () => {
    expect(files.filter((f) => !f.startsWith('worker/') && !f.startsWith('src/'))).toEqual([])
  })
})
