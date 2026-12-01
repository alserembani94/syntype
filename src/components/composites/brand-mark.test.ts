/** The favicon and the promo template draw the same mark as BrandMark (docs/brand.md). */
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const paths = (text: string) => [...text.matchAll(/\bd[=:]\s*["'{]?["']?([MLHVQCZ][^"']+)["']/g)].map((m) => m[1])
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')

it('public/favicon.svg uses the same paths as BrandMark', () => {
  const component = [...read('./brand-mark.tsx').matchAll(/^const \w+ =\s*'([^']+)'/gm)].map((m) => m[1])
  expect(component).toHaveLength(2)
  expect(paths(read('../../../public/favicon.svg'))).toEqual(component)
})

it("the promo template's mark uses the same paths as BrandMark", () => {
  const component = [...read('./brand-mark.tsx').matchAll(/^const \w+ =\s*'([^']+)'/gm)].map((m) => m[1])
  expect(paths(read('../../../scripts/promo/promo.html'))).toEqual(component)
})
