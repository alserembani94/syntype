/**
 * While typing, only the editor and the status bar render (CLAUDE.md,
 * Performance): the header and the settings row are memoised blocks whose
 * handlers come through useStableCallback, so a keystroke must not render
 * them. The app marks each region with <RenderMark> (src/lib/renderMark.tsx),
 * whose Profiler records every render in window.__renders in a development
 * build, as here. This types keys into the real app and counts.
 * `npm run measure:renders` measures the same regions' time per key in the
 * production profiling build, on demand.
 */
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { page } from 'vitest/browser'
import { Toaster } from '@/components/composites/toast'
import { loadLanguage } from '@/languages/catalog'
import { RenderMark } from '@/lib/renderMark'
import { openHistory } from '@/lib/history'
import type { LogEntry } from '@/lib/runcore'
import { writeSetting } from '@/lib/settings'
import { mount } from '@/test/mount'
import App from './App'

type Recorded = { __renders?: [id: string, ms: number][] }

/** Presses the snippet's next character, as a player would, from the editor's own text. */
async function typeNext() {
  const next = document.querySelector('.code .cur')?.textContent ?? ''
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: next === '↵' ? 'Enter' : next, bubbles: true, cancelable: true }))
  })
}

/**
 * Waits until the header hasn't rendered for a while: what it loads by itself (the account
 * check, which can finish late when every suite runs at once) isn't a keystroke's render.
 */
async function headerSettled() {
  const w = window as Recorded
  let seen = -1
  await expect
    .poll(
      () => {
        const now = (w.__renders ?? []).filter(([region]) => region === 'header').length
        const still = now === seen
        seen = now
        return still
      },
      { interval: 300, timeout: 10_000 },
    )
    .toBe(true)
}

/** Back to the defaults, in the settings cache and in storage, so no other test inherits these. */
function resetSettings() {
  writeSetting('autocomplete', true)
  writeSetting('length', 'medium')
  writeSetting('ghost', 'off')
  localStorage.clear()
  delete (window as Recorded).__renders
}

describe('typing renders only the editor', () => {
  beforeEach(resetSettings)
  afterEach(resetSettings)

  test('the header and settings row stay still for 20 keys', async () => {
    // Suggestions off, as measure:renders has them: the list opening is the editor's own render anyway.
    writeSetting('autocomplete', false)
    // Medium snippets are 120 to 300 characters: 21 keys never finish one, so the results never show.
    writeSetting('length', 'medium')
    await loadLanguage('javascript')
    await mount(
      <RenderMark id="app">
        <Toaster>
          <App />
        </Toaster>
      </RenderMark>,
    )
    await expect.element(page.getByRole('textbox', { name: 'Type the code here' })).toBeInTheDocument()
    // The first key starts the run (the screen switches to typing); count from the second.
    await typeNext()
    await headerSettled()
    const w = window as Recorded
    w.__renders = []
    for (let i = 0; i < 20; i++) await typeNext()
    const count = (id: string) => w.__renders!.filter(([region]) => region === id).length
    expect(count('editor')).toBeGreaterThanOrEqual(20)
    expect({ header: count('header'), settings: count('settings') }).toEqual({ header: 0, settings: 0 })
  })

  test('racing a ghost: still only the editor and status bar render, and the run records the same keys', async () => {
    writeSetting('autocomplete', false)
    writeSetting('length', 'short')
    writeSetting('ghost', 'best')
    await loadLanguage('javascript')
    const history = (await openHistory())!
    try {
      await mount(
        <RenderMark id="app">
          <Toaster>
            <App />
          </Toaster>
        </RenderMark>,
      )
      await expect.element(page.getByRole('textbox', { name: 'Type the code here' })).toBeInTheDocument()
      // A first run to the end, with no best yet: it becomes the ghost of the retry.
      while (document.querySelector('.code .cur')) await typeNext()
      await expect.poll(() => document.querySelector('[data-results]')).not.toBeNull()
      // Its save, then the retry: the ghost is looked for again between runs.
      await expect.poll(async () => (await history.runs()).length).toBe(1)
      await act(async () => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', bubbles: true, cancelable: true }))
      })
      await expect.element(page.getByRole('button', { name: /^Ghost: your best/ })).toBeInTheDocument()
      await typeNext()
      // The race is on once the ghost's box is in the editor (its layer loads on demand).
      await expect.poll(() => document.querySelector('.ghost-caret')).not.toBeNull()
      await headerSettled()
      // The pin is never a bare bar (it would be your caret's shape): its head is always on it.
      expect(document.querySelector('.ghost-caret > .ghost-head path')?.getAttribute('d')).toBeTruthy()
      const w = window as Recorded
      w.__renders = []
      for (let i = 0; i < 20 && document.querySelector('.code .cur'); i++) await typeNext()
      const count = (id: string) => w.__renders!.filter(([region]) => region === id).length
      expect({ header: count('header'), settings: count('settings') }).toEqual({ header: 0, settings: 0 })
      // The region that announces the result is there, empty, before the run ends: a live region
      // announces a change, so the same element must receive the words (S10, A6).
      const announcer = document.querySelector('.statusbar [role="status"]')
      expect(announcer?.textContent).toBe('')
      while (document.querySelector('.code .cur')) await typeNext()
      // Won or lost: "You beat your best by …" or "Your best was … faster".
      await expect.poll(() => announcer?.textContent ?? '').toMatch(/your best/i)
      expect(announcer!.isConnected).toBe(true)

      // Both runs pressed the same keys; the ghost added nothing to the second one's log (S17).
      await expect.poll(async () => (await history.runs()).length).toBe(2)
      const [first, second] = (await history.runs()).sort((a, b) => a.finishedAt.localeCompare(b.finishedAt))
      const keys = (log: LogEntry[] | undefined) => (log ?? []).filter((e) => e[0] !== 't' && e[0] !== 'p' && e[0] !== 'r').map((e) => e.slice(0, -1).join(':'))
      expect(second.ghost).toMatchObject({ kind: 'best', who: 'your best' })
      expect(first.ghost).toBeUndefined()
      expect(keys(await history.log(second.id))).toEqual(keys(await history.log(first.id)))
    } finally {
      // Whatever happened above, no runs are left for later tests.
      await history.clear()
      history.close()
    }
  })
})
