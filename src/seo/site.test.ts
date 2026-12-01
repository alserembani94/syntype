/**
 * SEO rules: every language has its own page, and every page has a title and
 * description of its own, short enough for search results to show whole.
 */
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LANGUAGES } from '../languages'
import { allPages, isRunsPath, languageAddress, isSitePath, languageFromPath, robotsTxt, SITE_URL, sitemapXml } from './site'

/** Longest title and description search results show without cutting them off. */
export const MAX_TITLE = 60
export const DESCRIPTION = { min: 70, max: 160 }

const pages = allPages(LANGUAGES)

describe('SEO pages', () => {
  it("every language page says what that language's snippets cover", () => {
    for (const l of LANGUAGES) expect(pages.find((p) => p.languageId === l.id)?.description, l.id).toContain(l.blurb)
  })

  it('the app gives a language the same address and title as its page', () => {
    for (const l of LANGUAGES) {
      const page = pages.find((p) => p.languageId === l.id)!
      expect(languageAddress(l)).toEqual({ path: page.path, title: page.title })
    }
  })

  it('there is a home page, one page per language and the leaderboard, each with its own address, title and description', () => {
    expect(pages.length).toBe(LANGUAGES.length + 2)
    expect(pages.at(-1)?.path).toBe('/leaderboard')
    expect(LANGUAGES.some((l) => l.id === 'leaderboard')).toBe(false)
    for (const key of ['path', 'file', 'url', 'title', 'description'] as const) {
      const values = pages.map((p) => p[key])
      expect(new Set(values).size, `${key}s repeat`).toBe(values.length)
    }
  })

  it.each(pages.map((p) => [p.path, p] as const))('%s has a title and description search results show whole', (_, p) => {
    expect(p.title.length, p.title).toBeLessThanOrEqual(MAX_TITLE)
    expect(p.description.length, p.description).toBeGreaterThanOrEqual(DESCRIPTION.min)
    expect(p.description.length, p.description).toBeLessThanOrEqual(DESCRIPTION.max)
    expect(p.url).toBe(SITE_URL + p.path)
  })

  it('a page address names its language, however it is written', () => {
    for (const l of LANGUAGES) {
      for (const path of [`/${l.id}`, `/${l.id}/`, `/${l.id}.html`]) expect(languageFromPath(path, LANGUAGES)).toBe(l.id)
    }
    expect(languageFromPath('/', LANGUAGES)).toBeNull()
    expect(languageFromPath('/nope', LANGUAGES)).toBeNull()
  })

  it('only the home page and language pages count as the site, so the app leaves other addresses alone', () => {
    expect(isSitePath('/', LANGUAGES)).toBe(true)
    expect(isSitePath('/index.html', LANGUAGES)).toBe(true)
    expect(isSitePath('/rust', LANGUAGES)).toBe(true)
    expect(isSitePath('/code/artifact/abc', LANGUAGES)).toBe(false)
  })

  it('/runs is the personal board: part of the site, never a language, never in the sitemap', () => {
    for (const p of ['/runs', '/runs/', '/runs.html']) {
      expect(isRunsPath(p)).toBe(true)
      expect(isSitePath(p, LANGUAGES)).toBe(true)
      expect(languageFromPath(p, LANGUAGES)).toBeNull()
    }
    expect(isRunsPath('/runsx')).toBe(false)
    expect(LANGUAGES.some((l) => l.id === 'runs')).toBe(false)
    expect(sitemapXml(pages)).not.toContain('/runs')
  })

  it('the sitemap lists every page, and robots.txt points to it', () => {
    const xml = sitemapXml(pages)
    for (const p of pages) expect(xml).toContain(`<loc>${p.url}</loc>`)
    expect(robotsTxt()).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`)
  })

  it('index.html has the blocks the page builder fills in', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
    for (const block of ['seo', 'about']) {
      expect(html).toContain(`<!-- ${block}:start -->`)
      expect(html).toContain(`<!-- ${block}:end -->`)
    }
  })
})

describe('privacy and fair-play pages', () => {
  it('have their own address, a title within 60 characters and a description of 70–160', async () => {
    const { privacyPage, fairPlayPage, policyPages, PRIVACY_CONTACT } = await import('./policies')
    for (const p of [privacyPage, fairPlayPage]) {
      expect(p.title.length, p.title).toBeLessThanOrEqual(60)
      expect(p.description.length, p.description).toBeGreaterThanOrEqual(70)
      expect(p.description.length, p.description).toBeLessThanOrEqual(160)
      expect(LANGUAGES.some((l) => `/${l.id}` === p.path)).toBe(false)
    }
    // The privacy page goes up only with a way to contact whoever runs the site.
    expect(policyPages().includes(privacyPage)).toBe(PRIVACY_CONTACT !== null)
  })
})

describe('brand page', () => {
  it('has its own address, a title within 60 characters and a description of 70–160', async () => {
    const { brandPage } = await import('./brand')
    expect(brandPage.title.length, brandPage.title).toBeLessThanOrEqual(60)
    expect(brandPage.description.length, brandPage.description).toBeGreaterThanOrEqual(70)
    expect(brandPage.description.length, brandPage.description).toBeLessThanOrEqual(160)
    expect(LANGUAGES.some((l) => `/${l.id}` === brandPage.path)).toBe(false)
  })

  it('names colours as primitives.css has them', async () => {
    const { BRAND_COLOURS } = await import('./brand')
    const css = readFileSync(new URL('../design/primitives.css', import.meta.url), 'utf8')
    for (const c of BRAND_COLOURS) expect(css, c.primitive).toMatch(new RegExp(`${c.primitive}:\\s*${c.hex};`, 'i'))
  })

  it('draws each colour with the Syntype Dark role that is that colour', async () => {
    const { BRAND_COLOURS } = await import('./brand')
    const themes = readFileSync(new URL('../themes/themes.css', import.meta.url), 'utf8')
    const dark = themes.slice(themes.indexOf('[data-syntype-theme="dark"]'))
    const block = dark.slice(0, dark.indexOf('}'))
    for (const c of BRAND_COLOURS) expect(block, c.role).toContain(`--${c.role}: var(${c.primitive});`)
  })

  it('offers downloads that exist in public/', async () => {
    const { DOWNLOADS } = await import('./brand')
    for (const d of DOWNLOADS) expect(existsSync(new URL(`../../public${d.file}`, import.meta.url)), d.file).toBe(true)
  })

  it('shows Syncat frames and themes that exist', async () => {
    const { SYNCAT_POSES, THEME_SHOWCASE } = await import('./brand')
    const { FRAMES } = await import('../components/cat/sprite')
    const { THEMES } = await import('../themes')
    for (const c of SYNCAT_POSES) expect(Object.keys(FRAMES)).toContain(c.frame)
    for (const id of THEME_SHOWCASE) expect(THEMES.map((t) => t.id)).toContain(id)
  })
})

describe('policy links in the game', () => {
  it('match the policy pages that are published', async () => {
    const { policyPages, POLICY_LINKS } = await import('./policies')
    expect(POLICY_LINKS).toEqual(policyPages().map((p) => ({ path: p.path, label: p.label })))
  })
})
