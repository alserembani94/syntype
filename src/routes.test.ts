import { describe, expect, it } from 'vitest'
import { CATALOG } from './languages/catalog'
import { languageAddress, VIEW_PAGES } from './seo/site'
import { NAV, ROUTES, viewOfPath } from './routes'

describe('the route table', () => {
  it('reads each view from its address, with or without .html or a trailing slash', () => {
    for (const [view, path] of [
      ['runs', '/runs'],
      ['board', '/leaderboard'],
      ['settings', '/settings'],
    ] as const) {
      for (const p of [path, `${path}.html`, `${path}/`]) expect(viewOfPath(p)).toBe(view)
    }
    for (const p of ['/', '/index.html', '/python', '/rust.html']) expect(viewOfPath(p)).toBe('type')
  })

  it("takes each view's page from src/seo/site.ts; the typing view's is the language's", () => {
    const python = CATALOG.find((l) => l.id === 'python')!
    expect(ROUTES.type.page(python)).toEqual(languageAddress(python))
    for (const v of ['runs', 'board', 'settings'] as const) {
      expect(ROUTES[v].page()).toBe(VIEW_PAGES[v])
      expect(ROUTES[v].isPath(VIEW_PAGES[v].path)).toBe(true)
    }
  })

  it("puts Type, My runs and Leaderboard in the header's nav, the leaderboard only on the site", () => {
    expect(NAV.map((n) => [n.view, n.label, !!n.siteOnly])).toEqual([
      ['type', 'Type', false],
      ['runs', 'My runs', false],
      ['board', 'Leaderboard', true],
    ])
  })
})
