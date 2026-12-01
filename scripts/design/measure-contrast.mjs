// npm run measure:contrast [-- --no-build --states a,b --themes a,b --viewports desktop] [--shots <dir>] [--out <dir>]
//
// The contrast report (docs/contrast-testing.md), step by step, each step given the flags it
// takes. Before this runner the steps were one `&&` chain in package.json, and npm appended
// the flags to the last step only, so `--themes` never narrowed the page measurement.
//   1. scripts/design/contrast-roles.ts: every theme's role pairs (always every theme: it's quick).
//   2. scripts/design/cvd-study.ts: the colour vision study.
//   3. scripts/visual/contrast.ts: what the browser draws, narrowed by --no-build, --states,
//      --themes and --viewports.
//   4. scripts/design/contrast-report.ts: the page, from the three above (--shots, --out).
import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'

const args = process.argv.slice(2)
/** The flags in `names` from the command line, each with its value unless it's a switch. */
const pick = (names, switches = []) =>
  args.flatMap((a, i) => (switches.includes(a) ? [a] : names.includes(a) && i + 1 < args.length ? [a, args[i + 1]] : []))

const steps = [
  ['scripts/design/contrast-roles.ts', '--out', '.visual/contrast/roles.json'],
  ['scripts/design/cvd-study.ts', '--out', '.visual/contrast/cvd.json'],
  ['scripts/visual/contrast.ts', ...pick(['--states', '--themes', '--viewports'], ['--no-build'])],
  ['scripts/design/contrast-report.ts', ...pick(['--shots', '--out'])],
]

// The first two write here without creating it.
mkdirSync('.visual/contrast', { recursive: true })
for (const step of steps) {
  console.log(`\n> ${step.join(' ')}`)
  const { status } = spawnSync(process.execPath, ['scripts/visual/run.mjs', ...step], { stdio: 'inherit' })
  if (status !== 0) process.exit(status ?? 1)
}
