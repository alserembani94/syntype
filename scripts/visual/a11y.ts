/**
 * npm run check:a11y [-- options]
 *
 * Runs axe-core on every state × theme × viewport and writes
 * .visual/a11y-<label>/report.json and summary.md. A failure is a WCAG 2.0–2.2
 * level A or AA rule; axe's best-practice rules are reported but don't fail.
 * Exits 1 on any failure, unless --record (for the baseline, which records
 * today's failures).
 *
 * Themes change only colours, so every rule runs once per state × viewport, in
 * the first theme, and the other themes run only color-contrast (target size
 * and the rest differ by viewport, not theme), plus link-in-text-block (links
 * told apart from text by colour, WCAG 1.4.1). By default the themes are
 * Syntype Light and Dark; `--themes all` checks every theme. The gallery's
 * states are left out by default: src/gallery/gallery.browser.test.tsx runs
 * axe on the static gallery in every theme (contrast recorded in a snapshot
 * rather than failed), and its focus, dialog and menu states only run here
 * when named with --states.
 *   --label <name>  --record  --no-build  --states a,b  --themes a,b|all  --viewports phone,desktop
 * `npm run check:pages` runs it last, on a build and server it shares with
 * the CSP and controls checks.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { AXE_EXEMPTIONS } from '../../src/test/axeExemptions'
import { OUT_DIR } from './config'
import { isEntry, runAlone } from './server'
import { STATES } from './states'
import { parseFilter, walk } from './walk'

const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

/** The WCAG levels we fail on (our bar: WCAG 2.2 AA). */
const FAIL_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa']
/** Findings that aren't failures, each with its reason: the shared list in src/test/axeExemptions.ts. */
const EXEMPTIONS = Object.values(AXE_EXEMPTIONS).map(({ rule, selector }) => ({ rule, selector }))

/** The default themes: Syntype Light and Dark, both held to WCAG AA. `--themes all` checks every theme. */
const DEFAULT_THEMES = ['light', 'dark']

interface Hit {
  state: string
  theme: string
  viewport: string
  nodes: number
  targets: string[]
}
interface Rule {
  id: string
  help: string
  helpUrl: string
  impact: string | null
  criteria: string[]
  fails: boolean
  hits: Hit[]
}

/** 'wcag143' → '1.4.3'. */
const criterion = (tag: string) => {
  const m = tag.match(/^wcag(\d)(\d)(\d+)$/)
  return m ? `${m[1]}.${m[2]}.${m[3]}` : null
}

/** The check, on the local server already running, with the command's options; true if it passed. */
export async function checkA11y(args: string[]): Promise<boolean> {
  const opt = (name: string) => {
    const i = args.indexOf(`--${name}`)
    return i >= 0 ? args[i + 1] : undefined
  }
  const label = opt('label') ?? 'current'
  const filter = parseFilter(args)
  if (!filter.themes) filter.themes = DEFAULT_THEMES
  else if (filter.themes.join() === 'all') delete filter.themes
  // The gallery's states are opt-in: src/gallery/gallery.browser.test.tsx runs axe on the static gallery
  // in every theme (failing on everything but contrast, which it records in a snapshot). Its focus, dialog
  // and menu states are checked only when named with --states.
  filter.states ??= STATES.filter((s) => s.area !== 'Gallery').map((s) => s.id)

  const rules = new Map<string, Rule>()
  let checked = 0
  await walk(
    async (page, { state, theme, viewport, first }) => {
      // axe uses the page's timers, which the typing states pause; nothing is captured here, so let time run.
      await page.clock.resume()
      // Finish every running transition, as screenshots do: themes cross-fade their colours, and contrast
      // measured mid-fade varies from run to run.
      // Twice, with a style pass between: finishing the theme's fade changes the colours that
      // controls with their own transitions (shadcn's transition-all) then start fading towards.
      // Endless animations (a spinner) can't finish and are left alone.
      await page.evaluate(() => {
        const finish = () => document.getAnimations().forEach((a) => a.effect?.getComputedTiming().endTime !== Infinity && a.finish())
        finish()
        void getComputedStyle(document.body).color // a style pass, so the finished state takes effect
        finish()
      })
      // evaluate() runs outside the page's CSP, so axe needs no script tag.
      await page.evaluate(axeSource)
      const result = await page.evaluate(
        async ({ tags, exemptions, all }) => {
          const axe = (
            window as unknown as {
              axe: {
                run: (
                  ctx: Document,
                  opts: object,
                ) => Promise<{ violations: { id: string; help: string; helpUrl: string; impact: string | null; tags: string[]; nodes: { target: string[] }[] }[] }>
              }
            }
          ).axe
          // Every rule in the first theme; after that only the rules that depend on colours, the one thing a theme changes.
          const runOnly = all ? { type: 'tag', values: [...tags, 'best-practice'] } : { type: 'rule', values: ['color-contrast', 'link-in-text-block'] }
          const r = await axe.run(document, { runOnly, resultTypes: ['violations'] })
          const exempt = (rule: string, target: string) => exemptions.some((e) => e.rule === rule && document.querySelector(target)?.closest(e.selector))
          return r.violations
            .map((v) => ({
              id: v.id,
              help: v.help,
              helpUrl: v.helpUrl,
              impact: v.impact,
              tags: v.tags,
              targets: v.nodes.map((n) => n.target.join(' ')).filter((t) => !exempt(v.id, t)),
            }))
            .filter((v) => v.targets.length)
        },
        { tags: FAIL_TAGS, exemptions: EXEMPTIONS, all: first },
      )
      checked++
      for (const v of result) {
        const rule = rules.get(v.id) ?? {
          id: v.id,
          help: v.help,
          helpUrl: v.helpUrl,
          impact: v.impact,
          criteria: v.tags.map(criterion).filter((c): c is string => !!c),
          fails: v.tags.some((t) => FAIL_TAGS.includes(t)),
          hits: [],
        }
        rule.hits.push({ state: state.id, theme, viewport, nodes: v.targets.length, targets: v.targets.slice(0, 5) })
        rules.set(v.id, rule)
      }
    },
    filter,
    { quickThemes: true },
  )

  const all = [...rules.values()].sort((a, b) => Number(b.fails) - Number(a.fails) || b.hits.length - a.hits.length)
  const dir = resolve(process.cwd(), OUT_DIR, `a11y-${label}`)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'report.json'), JSON.stringify({ checked, rules: all }, null, 1))
  const uniq = (xs: string[]) => [...new Set(xs)]
  const md = [
    `# Accessibility: ${label}`,
    '',
    `${checked} pages checked (state × theme × viewport; every rule in the first theme, colour rules in the rest). Fails on WCAG 2.2 A/AA; best practice is listed but doesn't fail.`,
    '',
    '| Rule | Fails | WCAG | Impact | Pages | States | Themes |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...all.map((r) => {
      const states = uniq(r.hits.map((h) => h.state))
      const themes = uniq(r.hits.map((h) => h.theme))
      return `| ${r.id}: ${r.help} | ${r.fails ? 'yes' : 'no'} | ${r.criteria.join(', ') || '–'} | ${r.impact ?? '–'} | ${r.hits.length} | ${states.length > 6 ? `${states.length} states` : states.join(', ')} | ${themes.length > 6 ? 'all' : themes.join(', ')} |`
    }),
  ].join('\n')
  writeFileSync(join(dir, 'summary.md'), md + '\n')
  const failing = all.filter((r) => r.fails)
  console.log(`${checked} pages checked; ${failing.length} failing WCAG rules, ${all.length - failing.length} best-practice findings. Report in ${OUT_DIR}/a11y-${label}/`)
  return failing.length === 0 || args.includes('--record')
}

if (isEntry(import.meta.url)) await runAlone(() => checkA11y(process.argv.slice(2)))
