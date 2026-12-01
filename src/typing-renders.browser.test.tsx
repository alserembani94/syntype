/**
 * While typing, only the editor and the status bar render (CLAUDE.md,
 * Performance): the header and the settings row are memoised blocks whose
 * handlers come through useStableCallback, so a keystroke must not render
 * them. The app marks each region with <RenderMark> (src/lib/renderMark.tsx),
 * whose Profiler records every render in window.__renders in a development
 * build, as here. This types keys into the real app and counts.
 * `npm run bench:renders` measures the same regions' time per key in the
 * production profiling build, on demand.
 */
import { act } from 'react'
import { describe, expect, test } from 'vitest'
import { page } from 'vitest/browser'
import { Toaster } from '@/components/composites/toast'
import { loadLanguage } from '@/languages/catalog'
import { RenderMark } from '@/lib/renderMark'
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

describe('typing renders only the editor', () => {
  test('the header and settings row stay still for 20 keys', async () => {
    // Suggestions off, as bench:renders has them: the list opening is the editor's own render anyway.
    localStorage.setItem('syntype:autocomplete', 'false')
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
    await new Promise((r) => setTimeout(r, 100))
    const w = window as Recorded
    w.__renders = []
    for (let i = 0; i < 20; i++) await typeNext()
    const count = (id: string) => w.__renders!.filter(([region]) => region === id).length
    expect(count('editor')).toBeGreaterThanOrEqual(20)
    expect({ header: count('header'), settings: count('settings') }).toEqual({ header: 0, settings: 0 })
  })
})
