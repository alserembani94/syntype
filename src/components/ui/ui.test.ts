/**
 * The palette test for shadcn components (design system step 6): every
 * colour class in src/components/ui is a theme role. A colour that isn't
 * draws nothing (Tailwind knows only the roles), so this catches it.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { fieldEdgeUndecided, missingColours, NOT_FIELDS, rewrite } from '../../../scripts/design/palette.ts'

const dir = new URL('./', import.meta.url)
const composites = new URL('../composites/', import.meta.url)
/** The shadcn components, and our composites built from them. */
const components = [
  ...readdirSync(dir).filter((f) => f.endsWith('.tsx')).map((f) => new URL(f, dir)),
  ...readdirSync(composites).filter((f) => f.endsWith('.tsx') && !f.includes('.test.')).map((f) => new URL(f, composites)),
]

describe('the palette guard', () => {
  it('finds colours that are not roles, and passes roles', async () => {
    expect(await missingColours('<div className="bg-primary text-muted-foreground data-open:bg-overlay/10 border-border" />')).toEqual([])
    expect(await missingColours('<div className="bg-black/10 hover:text-red-600 bg-white ring-sky-500/40" />')).toEqual([
      'bg-black/10',
      'hover:text-red-600',
      'bg-white',
      'ring-sky-500/40',
    ])
  })
  it('ignores classes that are not colours', async () => {
    expect(await missingColours('<div className="text-sm border-2 ring-3 shadow-md outline-none border-t text-balance bg-clip-padding" />')).toEqual([])
  })
  it('rewrites the reviewed colours', () => {
    expect(rewrite('"data-open:bg-black/10 bg-white"').source).toBe('"data-open:bg-overlay/10 bg-background"')
  })
  it('puts focus rings at full strength in every component', () => {
    expect(rewrite('"focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:ring-destructive/20"', 'src/components/ui/button.tsx').source).toBe(
      '"focus-visible:ring-3 focus-visible:ring-ring aria-invalid:ring-destructive/20"',
    )
  })
  it('gives field edges --input-border, and leaves fills and other edges on --input', () => {
    const field = '"border border-input disabled:bg-input/50 group-has-[:focus-visible]/field-label:not-data-checked:border-input dark:bg-input/30"'
    expect(rewrite(field, 'src/components/ui/checkbox.tsx').source).toBe(
      '"border border-input-border disabled:bg-input/50 group-has-[:focus-visible]/field-label:not-data-checked:border-input-border dark:bg-input/30"',
    )
    expect(rewrite('"border-input/30 bg-input/30"', 'src/components/ui/command.tsx').source).toBe('"border-input-border bg-input/30"')
    // An outline button's or toggle's edge isn't a field edge.
    expect(rewrite('"dark:border-input dark:bg-input/30"', 'src/components/ui/button.tsx').changes).toEqual([])
    expect(rewrite('"border border-input bg-transparent"', 'src/components/ui/toggle.tsx').changes).toEqual([])
  })
  it("gives a switch's off track --input-border", () => {
    expect(rewrite('"not-data-selected:bg-input dark:not-data-selected:bg-input/80 data-selected:bg-primary"', 'src/components/ui/switch.tsx').source).toBe(
      '"not-data-selected:bg-input-border dark:not-data-selected:bg-input-border data-selected:bg-primary"',
    )
  })
  it('leaves rewritten classes as they are', () => {
    const done = '"border-input-border focus-visible:ring-ring not-data-selected:bg-input-border"'
    for (const f of ['input', 'switch', 'button']) expect(rewrite(done, `src/components/ui/${f}.tsx`).changes, f).toEqual([])
  })
})

/** A component's code without its comments, which name the classes they replaced ("not ring-ring/50"). */
const code = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')

describe('field edges', () => {
  it('every component with a plain border-input edge is decided: a field (FIELDS) or not (NOT_FIELDS)', () => {
    const undecided = components.filter((u) => fieldEdgeUndecided(code(readFileSync(u, 'utf8')), u.pathname)).map((u) => u.pathname.split('/').pop())
    expect(undecided).toEqual([])
  })
  it('NOT_FIELDS names only components that still use border-input', () => {
    const uses = (name: string) => /(?<![\w-])border-input(?![\w-])/.test(code(readFileSync(new URL(`${name}.tsx`, dir), 'utf8')))
    for (const name of NOT_FIELDS) expect(uses(name), name).toBe(true)
  })
})

describe.each(components.map((u) => [u.pathname.split('/components/')[1], u]))('%s', (path, file) => {
  it('uses only theme roles for colour', async () => {
    expect(await missingColours(readFileSync(file, 'utf8'))).toEqual([])
  })
  it("keeps ui:add's rewrites: focus rings at full strength (no ring-ring/50), field edges on --input-border", () => {
    // What ui:add would still change here: a ring-ring/50 or a field edge on plain border-input that came back.
    expect(rewrite(code(readFileSync(file, 'utf8')), path).changes).toEqual([])
  })
})
