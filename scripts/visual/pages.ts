/**
 * npm run check:pages [-- --themes a,b|all] [--no-build]
 *
 * The page checks in one run, on one build and one local server: the Content
 * Security Policy (check:csp), the controls by keyboard and pointer
 * (check:controls), then accessibility (check:a11y) last, because it's the
 * slowest. --themes goes to the accessibility part; by default it checks
 * Syntype Light and Dark. Every part runs, even after one fails, and the
 * summary names each; exits 1 if any failed. Each part is still its own
 * command, for working on one.
 */
import { checkA11y } from './a11y'
import { checkControls } from './controls'
import { checkCsp } from './csp'
import { runAlone } from './server'

const args = process.argv.slice(2)
if (args.includes('--help')) {
  console.log('npm run check:pages [-- --themes a,b|all] [--no-build]\n\nCSP, then controls, then accessibility (--themes, default light,dark), on one build and server.')
  process.exit(0)
}
const themes = args.includes('--themes') ? args[args.indexOf('--themes') + 1] : undefined
if (themes !== undefined && (!themes || themes.startsWith('--'))) throw new Error('--themes needs theme ids: --themes light,dark or --themes all')

const parts: [string, () => Promise<boolean>][] = [
  ['Content Security Policy (check:csp)', checkCsp],
  ['controls (check:controls)', checkControls],
  ['accessibility (check:a11y)', () => checkA11y(themes ? ['--themes', themes] : [])],
]

await runAlone(async () => {
  const results: [string, boolean][] = []
  for (const [name, check] of parts) {
    console.log(`\n▶ ${name}`)
    let ok = false
    try {
      ok = await check()
    } catch (e) {
      console.error(e)
    }
    results.push([name, ok])
  }
  console.log('\ncheck:pages')
  for (const [name, ok] of results) console.log(`  ${ok ? 'passed' : 'FAILED'}  ${name}`)
  return results.every(([, ok]) => ok)
})
