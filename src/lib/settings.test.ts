import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** A fresh localStorage holding `saved` (values as the app writes them, JSON), and a fresh registry reading it. */
async function withSaved(saved: Record<string, unknown>) {
  const store = new Map(Object.entries(saved).map(([k, v]) => [`syntype:${k}`, JSON.stringify(v)]))
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  })
  vi.resetModules()
  const settings = await import('./settings')
  return { ...settings, store }
}

beforeEach(() => vi.resetModules())
afterEach(() => vi.unstubAllGlobals())

describe('saved settings from older versions', () => {
  it('the removed "any" length, or anything unknown, opens as medium', async () => {
    for (const saved of ['any', 'huge', 3]) expect((await withSaved({ length: saved })).readSetting('length')).toBe('medium')
    expect((await withSaved({})).readSetting('length')).toBe('medium')
    for (const l of ['short', 'medium', 'long', 'extended']) expect((await withSaved({ length: l })).readSetting('length')).toBe(l)
  })

  it('drops bests for the "any" length, which mixed lengths, and keeps the rest', async () => {
    const { readSetting } = await withSaved({
      bests: {
        'python:any': 90,
        'python:any:autoclose:autocomplete': 95,
        'python:short': 70,
        'rust:long:autoclose': 60,
      },
    })
    expect(readSetting('bests')).toEqual({ 'python:short': 70, 'rust:long:autoclose': 60 })
  })

  it('still renames bests saved under the old "intellisense" name', async () => {
    expect((await withSaved({ bests: { 'go:medium:intellisense': 50 } })).readSetting('bests')).toEqual({ 'go:medium:autocomplete': 50 })
  })

  it('carries autocomplete over from "intellisense", which the new key wins over', async () => {
    expect((await withSaved({ intellisense: false })).readSetting('autocomplete')).toBe(false)
    expect((await withSaved({ intellisense: false, autocomplete: true })).readSetting('autocomplete')).toBe(true)
    expect((await withSaved({})).readSetting('autocomplete')).toBe(true)
  })
})

describe('the settings registry', () => {
  it('gives the default for a missing or invalid value', async () => {
    const { readSetting } = await withSaved({ smoothCaret: 'yes', codeSize: 'huge' })
    expect(readSetting('smoothCaret')).toBe(true)
    expect(readSetting('cat')).toBe(true)
    expect(readSetting('codeSize')).toBe('medium')
    expect(readSetting('codeFont')).toBe('jetbrains-mono')
    expect(readSetting('language')).toBe('')
  })

  it('saves under the same syntype: keys index.html and older versions use', async () => {
    const { writeSetting, readSetting, store } = await withSaved({})
    writeSetting('cat', false)
    writeSetting('length', 'long')
    expect(store.get('syntype:cat')).toBe('false')
    expect(store.get('syntype:length')).toBe('"long"')
    expect(readSetting('cat')).toBe(false)
  })

  it('works without storage (private windows, blocked storage)', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    })
    const { readSetting, writeSetting } = await import('./settings')
    expect(readSetting('autoClose')).toBe(true)
    writeSetting('autoClose', false)
    expect(readSetting('autoClose')).toBe(false)
  })
})
