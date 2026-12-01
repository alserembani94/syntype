/**
 * Syntype's mark: a keycap shaped like a cat's head, with a terminal prompt
 * on it. Drawn in the theme's primary colour with the prompt in its
 * foreground, so it follows every theme as the wordmark's "type" does.
 * public/favicon.svg draws the same paths in Syntype Dark's colours
 * (brand-mark.test.ts keeps them equal); docs/brand.md has the rules.
 */
const CAT =
  'M2.61 50.29V25.47C2.61 20.9 3.59 14.37 7.64 7.18Q9.6 2.61 13.52 5.22L21.16 16Q23.77 17.63 27.04 17.63H36.96Q40.23 17.63 42.84 16L50.48 5.22Q54.4 2.61 56.36 7.18C60.41 14.37 61.39 20.9 61.39 25.47V50.29Q61.39 60.08 51.59 60.08H12.41Q2.61 60.08 2.61 50.29Z'
const PROMPT =
  'M13.7 52.57V47.02L24.96 42.08Q25.78 41.71 26.68 41.47Q27.58 41.22 28.11 41.14Q27.58 41.06 26.68 40.84Q25.78 40.61 24.96 40.24L13.7 35.31V29.71L32.47 38.2V44.04ZM37.16 48H49.27Q50.3 48 50.3 49.03V51.54Q50.3 52.57 49.27 52.57H37.16Q36.13 52.57 36.13 51.54V49.03Q36.13 48 37.16 48Z'

/** Decorative: the name beside it (or the control's label) says what it is. Size it with `size-*`. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" className={className}>
      <path className="fill-primary" d={CAT} />
      <path className="fill-primary-foreground" d={PROMPT} />
    </svg>
  )
}
