/**
 * The saved theme and the pages' boot scripts agree: saveTheme keeps the
 * theme's scheme beside it (SCHEME_KEY), and every page's
 * <script id="theme-boot"> reads it back into data-scheme before the first
 * paint, so Tailwind's dark: variant is right from the start.
 */
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyTheme, loadTheme, saveTheme, SCHEME_KEY, startTheme, SYSTEM_THEME, THEMES } from '.'

/** A localStorage and a <html> element, enough for storage.ts, applyTheme and the boot scripts. */
function fakes() {
  const items = new Map<string, string>()
  const localStorage = {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, String(v)),
    removeItem: (k: string) => void items.delete(k),
  }
  const attrs = new Map<string, string>()
  const documentElement = {
    setAttribute: (k: string, v: string) => void attrs.set(k, String(v)),
    removeAttribute: (k: string) => void attrs.delete(k),
    getAttribute: (k: string) => attrs.get(k) ?? null,
    style: { setProperty: () => {} },
  }
  return { items, attrs, localStorage, document: { documentElement } }
}

let env: ReturnType<typeof fakes>
beforeEach(() => {
  env = fakes()
  vi.stubGlobal('localStorage', env.localStorage)
  vi.stubGlobal('document', env.document)
})
afterEach(() => vi.unstubAllGlobals())

describe('saveTheme and startTheme', () => {
  it('saveTheme keeps the scheme beside the theme', () => {
    saveTheme('dark')
    expect(env.items.get(`syntype:${SCHEME_KEY}`)).toBe('"dark"')
    saveTheme('github-light')
    expect(env.items.get(`syntype:${SCHEME_KEY}`)).toBe('"light"')
  })

  it('System keeps no scheme: it follows the computer', () => {
    saveTheme(SYSTEM_THEME)
    expect(env.items.get(`syntype:${SCHEME_KEY}`)).toBe('null')
  })

  it('startTheme repairs a scheme missing from a theme saved before it was kept, and applies the theme', () => {
    env.items.set('syntype:theme', '"one-dark-pro"')
    startTheme()
    expect(env.items.get(`syntype:${SCHEME_KEY}`)).toBe('"dark"')
    expect(env.attrs.get('data-syntype-theme')).toBe('one-dark-pro')
    expect(env.attrs.get('data-scheme')).toBe('dark')
    expect(loadTheme()).toBe('one-dark-pro')
  })
})

describe.each(['index.html', 'admin.html', 'admin/gallery.html'])("%s's boot script", (page) => {
  const html = readFileSync(new URL(`../../${page}`, import.meta.url), 'utf8')
  const boot = html.match(/<script id="theme-boot">([\s\S]*?)<\/script>/)?.[1]

  it('reads the scheme saveTheme keeps', () => {
    expect(boot, `${page} has a <script id="theme-boot">`).toBeDefined()
    expect(boot).toContain(`'syntype:${SCHEME_KEY}'`)
  })

  it.each(THEMES.map((t) => t.id))('sets what applyTheme does for %s', (id) => {
    saveTheme(id)
    new Function('localStorage', 'document', boot!)(env.localStorage, env.document)
    // applyTheme on a second, untouched page.
    const applied = fakes()
    vi.stubGlobal('document', applied.document)
    applyTheme(id)
    expect(Object.fromEntries(env.attrs)).toEqual(Object.fromEntries(applied.attrs))
    // System sets neither; every other theme sets both.
    expect(env.attrs.has('data-scheme')).toBe(id !== SYSTEM_THEME)
    expect(env.attrs.get('data-syntype-theme')).toBe(id === SYSTEM_THEME ? undefined : id)
  })
})
