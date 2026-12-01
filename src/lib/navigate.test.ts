/**
 * The site's address and title (src/lib/navigate.ts, src/lib/address.ts),
 * with a stand-in for the browser's location, history and document: both
 * modules read the address when they load, so each test loads them afresh.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { languageInfo } from '../languages/catalog'

/** Opens the site at `url`, and the modules as that page would load them. */
async function openAt(url: string) {
  const u = new URL(url, 'http://localhost')
  const location = { protocol: 'http:', pathname: u.pathname, search: u.search, hash: u.hash }
  const go = (path: string) => {
    const next = new URL(path, 'http://localhost')
    Object.assign(location, { pathname: next.pathname, search: next.search, hash: next.hash })
  }
  const history = { pushState: vi.fn((_: unknown, __: string, path: string) => go(path)), replaceState: vi.fn((_: unknown, __: string, path: string) => go(path)) }
  const document = { title: 'From the HTML' }
  vi.stubGlobal('location', location)
  vi.stubGlobal('history', history)
  vi.stubGlobal('document', document)
  vi.resetModules()
  const [{ navigate }, address] = await Promise.all([import('./navigate'), import('./address')])
  return { navigate, address, location, history, document }
}

afterEach(() => vi.unstubAllGlobals())

const python = languageInfo('python')
const rust = languageInfo('rust')

describe('navigate', () => {
  it("replace on the typing view moves to the language's page, keeping the query", async () => {
    const { navigate, location, history, document } = await openAt('/python?x=1')
    navigate('replace', rust)
    expect(history.replaceState).toHaveBeenCalledWith(null, '', '/rust?x=1')
    expect(location.pathname).toBe('/rust')
    expect(document.title).toBe('Rust Typing Test for Programmers | Syntype')
    expect(history.pushState).not.toHaveBeenCalled()
  })

  it('replace on Settings or My runs keeps the address and its title', async () => {
    for (const [path, title] of [
      ['/settings', 'Settings | Syntype'],
      ['/runs?lang=python&length=short', 'My runs | Syntype'],
    ]) {
      const { navigate, location, history, document } = await openAt(path)
      const before = location.pathname + location.search
      navigate('replace', rust)
      expect(location.pathname + location.search).toBe(before)
      expect(history.replaceState).not.toHaveBeenCalled()
      expect(document.title).toBe(title)
    }
  })

  it("push adds a step to the view's page, with its title", async () => {
    const { navigate, location, history, document } = await openAt('/python')
    navigate('push', python, 'runs')
    expect(history.pushState).toHaveBeenCalledWith(null, '', '/runs')
    expect(document.title).toBe('My runs | Syntype')
    navigate('push', python, 'type')
    expect(location.pathname).toBe('/python')
    expect(document.title).toBe('Python Typing Test for Programmers | Syntype')
  })

  it('popped only sets the title: the browser has already moved', async () => {
    const { navigate, history, document } = await openAt('/leaderboard')
    navigate('popped', python, 'board')
    expect(history.pushState).not.toHaveBeenCalled()
    expect(history.replaceState).not.toHaveBeenCalled()
    expect(document.title).toBe('Code Typing Leaderboards by Language | Syntype')
  })

  it('does nothing off the site (the artifact)', async () => {
    const { navigate, history, document } = await openAt('/code/artifact/abc')
    navigate('push', python, 'runs')
    expect(history.pushState).not.toHaveBeenCalled()
    expect(document.title).toBe('From the HTML')
  })
})

describe('addressPlace', () => {
  it('reads a language page', async () => {
    const { address } = await openAt('/python')
    expect(address.onSite).toBe(true)
    expect(address.addressPlace()).toEqual({ view: 'type', language: 'python', length: null })
  })

  it("reads the language and length from /runs and /leaderboard's query", async () => {
    const { address } = await openAt('/runs?lang=rust&length=long')
    expect(address.addressPlace()).toEqual({ view: 'runs', language: 'rust', length: 'long' })
    expect(address.lengthInAddress).toBe('long')
    expect(address.startLanguageId()).toBe('rust')
    const board = await openAt('/leaderboard.html?lang=go&length=short')
    expect(board.address.addressPlace()).toEqual({ view: 'board', language: 'go', length: 'short' })
  })

  it('ignores an unknown language or length', async () => {
    const { address } = await openAt('/runs?lang=klingon&length=huge')
    expect(address.addressPlace()).toEqual({ view: 'runs', language: null, length: null })
  })

  it('follows the address as it changes (Back and Forward)', async () => {
    const { address, location } = await openAt('/runs?lang=rust')
    Object.assign(location, { pathname: '/settings', search: '' })
    expect(address.addressPlace()).toEqual({ view: 'settings', language: null, length: null })
  })

  it("off the site, it's the typing view and says nothing", async () => {
    const { address } = await openAt('/code/artifact/abc?lang=rust')
    expect(address.addressPlace()).toEqual({ view: 'type', language: null, length: null })
  })
})
