/** The cat's frames: every frame the same size, only the legend's characters, and every pose's frames drawn. */
import { describe, expect, it } from 'vitest'
import { CELLS, FRAMES, framePaths, POSES } from './sprite'

describe('cat sprite', () => {
  it.each(Object.entries(FRAMES))('%s is 16 × 12 cells of . o f e', (_, rows) => {
    expect(rows).toHaveLength(CELLS.h)
    for (const row of rows) expect(row).toMatch(new RegExp(`^[.ofe]{${CELLS.w}}$`))
  })

  it('every pose uses frames that exist, and every frame is used', () => {
    const used = new Set(Object.values(POSES).flatMap((p) => p.frames))
    expect([...used].every((f) => f in FRAMES)).toBe(true)
    expect(Object.keys(FRAMES).filter((f) => !used.has(f as keyof typeof FRAMES))).toEqual([])
  })

  it('turns a frame into one square per cell, shifted for its place in a sheet', () => {
    const { o, e } = framePaths('sit', 16)
    expect(o.match(/M/g)?.length).toBe(FRAMES.sit.join('').split('o').length - 1)
    expect(e).toBe('M26 4h1v1h-1zM28 4h1v1h-1z')
  })
})
