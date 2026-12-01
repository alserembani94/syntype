/**
 * The favicon and the promo template draw the same mark as BrandMark, and the
 * static pages (scripts/build-pages.mjs) read its two paths from it (docs/brand.md).
 */
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const paths = (text: string) => [...text.matchAll(/\bd[=:]\s*["'{]?["']?([MLHVQCZ][^"']+)["']/g)].map((m) => m[1])
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
const component = [...read('./brand-mark.tsx').matchAll(/^const \w+ =\s*'([^']+)'/gm)].map((m) => m[1])

it('BrandMark has its two paths', () => {
  expect(component).toHaveLength(2)
})

it('public/favicon.svg uses the same paths as BrandMark', () => {
  expect(paths(read('../../../public/favicon.svg'))).toEqual(component)
})

it('the brand download public/brand/syntype-mark.svg uses the same paths as BrandMark', () => {
  expect(paths(read('../../../public/brand/syntype-mark.svg'))).toEqual(component)
})

it("the promo template's mark uses the same paths as BrandMark", () => {
  expect(paths(read('../../../scripts/promo/promo.html'))).toEqual(component)
})
