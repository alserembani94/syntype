/**
 * Language conformance runs in several files (conformance.<group>.test.ts), one per
 * group of languages, so Vitest runs them in parallel; the rules themselves are in
 * src/test/conformance.ts. These check that the files together hold every language
 * to the rules exactly once, so registering a language is still enough.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LANGUAGES } from '.'
import { CONFORMANCE_GROUPS, groupOf } from '../test/conformance'

describe('R1 · every language has a unique id', () => {
  it('ids do not repeat', () => {
    const ids = LANGUAGES.map((l) => l.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('the conformance files', () => {
  const files = readdirSync(__dirname).filter((f) => /^conformance\..+\.test\.ts$/.test(f))
  const runs = files.flatMap((f) => [...readFileSync(`${__dirname}/${f}`, 'utf8').matchAll(/conformanceSuite\('([^']+)'\)/g)].map((m) => m[1]))

  it('run each group exactly once', () => {
    expect([...runs].sort()).toEqual([...CONFORMANCE_GROUPS].sort())
  })

  it('put every language in a group that runs, and leave no group empty', () => {
    for (const l of LANGUAGES) expect(CONFORMANCE_GROUPS, l.id).toContain(groupOf(l))
    for (const g of CONFORMANCE_GROUPS)
      expect(
        LANGUAGES.some((l) => groupOf(l) === g),
        g,
      ).toBe(true)
  })
})
