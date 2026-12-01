/**
 * Which colour classes in a component would draw nothing. Since design system
 * step 5, Tailwind's only colours are the theme roles, so a class like
 * bg-black/10 or text-red-600 produces no CSS at all and its colour silently
 * vanishes. Tailwind itself is asked (with the app's own stylesheet), so the
 * answer is exact.
 *
 * Used by `npm run ui:add` (scripts/ui-add.ts) and src/components/ui/ui.test.ts.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { compile } from '@tailwindcss/node'

/**
 * The components whose edges are field edges: text fields, input groups (the
 * pickers' search box in command), checkboxes and radios. A switch's off track
 * has its own entry; outline buttons, toggles and tabs keep --input.
 */
const FIELDS = ['input', 'textarea', 'input-group', 'checkbox', 'radio-group', 'command']
/**
 * Components that keep border-input because their edge isn't a field's: an
 * outline button, a selected tab in dark themes, an outline toggle. A new
 * component with border-input goes in FIELDS or here: ui:add warns until it
 * does, and ui.test.ts fails.
 */
export const NOT_FIELDS = ['button', 'tabs', 'toggle']

/** A plain border-input (not border-input-border) edge, as REWRITES' field entry matches it. */
const PLAIN_INPUT_EDGE = /(?<![\w-])border-input(?:\/\d+)?(?![\w/-])/

/** Whether a component uses border-input without a decision on whether it's a field edge (FIELDS or NOT_FIELDS). */
export function fieldEdgeUndecided(source: string, file: string) {
  const name = file
    .split('/')
    .pop()!
    .replace(/\.tsx?$/, '')
  return !FIELDS.includes(name) && !NOT_FIELDS.includes(name) && PLAIN_INPUT_EDGE.test(source)
}

/**
 * Classes in shadcn's Nova style that we replace, each with its replacement:
 * colours that aren't roles (reviewed in design system step 6), and the
 * accessibility fixes every installed copy carries as a "Local edit:"
 * (contrast round, November 2026). An entry with `files` applies only to those
 * components (src/components/ui/<name>.tsx). Add an entry only with a reason.
 */
export const REWRITES: { from: RegExp; to: string; why: string; files?: string[] }[] = [
  { from: /\bbg-black\/(\d+)\b/g, to: 'bg-overlay/$1', why: 'dialog and sheet backdrops: the theme overlay colour at the same opacity' },
  { from: /\bbg-white\b/g, to: 'bg-background', why: "the slider thumb: the theme's page colour instead of white, so it reads in dark themes too" },
  {
    from: /(?<![\w-])ring-ring\/50(?![\w/-])/g,
    to: 'ring-ring',
    why: 'focus rings at full strength: WCAG 1.4.11 needs 3:1, and half strength was 1.9–2.95:1',
  },
  {
    from: /(?<![\w-])border-input(?:\/\d+)?(?![\w/-])/g,
    to: 'border-input-border',
    why: 'field edges use --input-border (3:1 against the page, WCAG 1.4.11); --input stays for their fills',
    files: FIELDS,
  },
  {
    from: /(?<![\w-])((?:dark:)?(?:not-data-selected|data-unchecked):)bg-input(?:\/\d+)?(?![\w/-])/g,
    to: '$1bg-input-border',
    why: "a switch's off track is a field edge: --input-border, 3:1 against the page (WCAG 1.4.11)",
    files: ['switch'],
  },
]

/** Utilities whose value is a colour (the part before the colour name). */
const COLOUR_UTILITY =
  /^-?(bg|text|border|border-[xytrblse]|ring|ring-offset|inset-ring|outline|fill|stroke|from|via|to|decoration|divide|placeholder|caret|accent|shadow|inset-shadow|drop-shadow|text-shadow)-(.+)$/

/** Values after those prefixes that are not colours (sizes, styles, keywords). */
const NOT_A_COLOUR =
  /^(\d.*|\[.*\]|\(.*\)|px|none|solid|dashed|dotted|double|hidden|inherit|current|transparent|xs|sm|md|lg|xl|\dxl|base|left|right|center|justify|start|end|clip|clip-.*|ellipsis|wrap|nowrap|balance|pretty|auto|offset-.*|inset|x|y|t|r|b|l|s|e|collapse|separate|fixed|local|scroll|repeat.*|no-repeat|cover|contain|top|bottom|origin-.*|blend-.*|linear.*|radial.*|conic.*|gradient.*|underline|overline|line-through|wavy|from-font|thickness.*|opacity-.*|tight|snug|normal|relaxed|loose|display|mono|sans|serif)$/

/** Class-like tokens in a source file: everything between quotes or backticks, split on spaces. */
export function classTokens(source: string) {
  const tokens = new Set<string>()
  for (const m of source.matchAll(/(["'`])((?:(?!\1)[^\\\n]|\\.)*)\1/g))
    for (const t of m[2].split(/\s+/)) if (t && /^[!-]?[a-z@[(][\w\-:/.[\]()%,!&*>=@"'#+]*$/i.test(t)) tokens.add(t)
  return [...tokens]
}

/** The utility itself, without variants (data-open:, dark:, hover:) or the ! marker. */
const base = (token: string) => {
  let depth = 0
  let cut = 0
  for (let i = 0; i < token.length; i++) {
    const c = token[i]
    if (c === '[' || c === '(') depth++
    else if (c === ']' || c === ')') depth--
    else if (c === ':' && depth === 0) cut = i + 1
  }
  return token.slice(cut).replace(/^!|!$/g, '')
}

let build: ((candidates: string[]) => string) | undefined
async function tailwind() {
  if (!build) {
    const dir = fileURLToPath(new URL('../../src/styles/', import.meta.url))
    const compiler = await compile(readFileSync(dir + 'system.css', 'utf8'), { base: dir, onDependency: () => {} })
    build = compiler.build
  }
  return build
}

/** The colour classes in `source` that Tailwind writes no CSS for. */
export async function missingColours(source: string) {
  const build = await tailwind()
  const colourish = classTokens(source).filter((t) => {
    const m = base(t).match(COLOUR_UTILITY)
    return m && !NOT_A_COLOUR.test(m[2])
  })
  const css = build(colourish)
  // Tailwind escapes a class's special characters in its selector.
  const selector = (t: string) => '.' + t.replace(/[^\w-]/g, (c) => `\\${c}`)
  return colourish.filter((t) => !css.includes(selector(t)))
}

/**
 * Applies REWRITES to a component's source, returning the new source and what
 * changed. `file` (its path) picks the entries limited to some components.
 */
export function rewrite(source: string, file = '') {
  const changes: string[] = []
  const name = file
    .split('/')
    .pop()!
    .replace(/\.tsx?$/, '')
  let out = source
  for (const r of REWRITES.filter((r) => !r.files || r.files.includes(name)))
    out = out.replace(r.from, (...m) => {
      const to = r.to.replace(/\$(\d)/g, (_, i) => m[Number(i)])
      changes.push(`${m[0]} → ${to}`)
      return to
    })
  return { source: out, changes }
}
