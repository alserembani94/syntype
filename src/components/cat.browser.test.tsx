/**
 * The status-bar cat follows the run and the player: asleep while typing,
 * awake and waiting while a run is paused, dozing while the player is away
 * before a run or on the results, and a button only when it isn't in the way.
 */
import { afterEach, expect, test, vi } from 'vitest'
import { page } from 'vitest/browser'
import { mount } from '@/test/mount'
import { Cat } from './Cat'

const pose = () => document.querySelector('.cat')?.getAttribute('data-pose')
const pet = () => page.getByRole('button', { name: 'Pet the cat' })

afterEach(() => vi.restoreAllMocks())

test('sleeps while typing, not a button', async () => {
  await mount(<Cat phase="running" paused={false} />)
  expect(pose()).toBe('sleep')
  expect(document.querySelector('button.cat-pet')).toBeNull()
})

test('wakes and waits while the run is paused, and sleeps again at once on return', async () => {
  await mount(<Cat phase="running" paused={false} />)
  await mount(<Cat phase="running" paused />)
  await vi.waitFor(() => expect(pose()).toBe('wait'), { timeout: 3000 })
  await expect.element(pet()).toBeVisible()
  await mount(<Cat phase="running" paused={false} />)
  expect(pose()).toBe('sleep')
})

test('dozes while the player is away before a run, and wakes when they return', async () => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  await mount(<Cat phase="ready" paused={false} />)
  await vi.waitFor(() => expect(pose()).toBe('sit'))
  vi.spyOn(document, 'hasFocus').mockReturnValue(false)
  window.dispatchEvent(new Event('blur'))
  await vi.waitFor(() => expect(pose()).toBe('sleep'), { timeout: 3000 })
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  window.dispatchEvent(new Event('focus'))
  await vi.waitFor(() => expect(pose()).not.toBe('sleep'), { timeout: 1000 })
  await vi.waitFor(() => expect(pose()).toBe('sit'), { timeout: 3000 })
})

const reaction = () => document.querySelector('.cat')?.getAttribute('data-pet')
const CALM = ['heart', 'purr', 'slowBlink', 'knead']

test('petting keeps focus where it was, and each pet picks a calm reaction, never the same twice running', async () => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  await mount(<Cat phase="ready" paused={false} />)
  const before = document.activeElement
  const seen: string[] = []
  for (let i = 0; i < 4; i++) {
    await pet().click()
    expect(document.activeElement).toBe(before)
    const kind = reaction()!
    expect(CALM).toContain(kind)
    seen.push(kind)
    await vi.waitFor(() => expect(reaction()).toBeNull(), { timeout: 2500 })
  }
  for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1])
})

test('a heart floats up when the reaction is a heart', async () => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  vi.spyOn(Math, 'random').mockReturnValue(0)
  await mount(<Cat phase="ready" paused={false} />)
  await pet().click()
  expect(reaction()).toBe('heart')
  expect(document.querySelector('.cat-heart')).not.toBeNull()
})

test('pets in quick succession restart the reaction rather than stacking', async () => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  await mount(<Cat phase="ready" paused={false} />)
  await pet().click()
  const first = reaction()
  await pet().click()
  await pet().click()
  expect(reaction()).toBe(first)
  expect(document.querySelectorAll('.cat-heart').length).toBeLessThanOrEqual(1)
  expect(document.querySelectorAll('.cat-purr').length).toBeLessThanOrEqual(2)
})

test('its mood picks the reaction: a head bump while waiting, a happy hop after a best, a sleepy peek while dozing', async () => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  await mount(<Cat phase="running" paused />)
  await pet().click()
  expect(reaction()).toBe('bump')
  await mount(<Cat phase="done" paused={false} cheer="best" />)
  await pet().click()
  expect(reaction()).toBe('happy')
  vi.spyOn(document, 'hasFocus').mockReturnValue(false)
  window.dispatchEvent(new Event('blur'))
  await vi.waitFor(() => expect(pose()).toBe('sleep'), { timeout: 4000 })
  await pet().click()
  expect(reaction()).toBe('sleepy')
})

test('celebrates the results with hops, then sits', async () => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  await mount(<Cat phase="running" paused={false} />)
  await mount(<Cat phase="done" paused={false} cheer="done" />)
  await vi.waitFor(() => expect(pose()).toBe('wait'))
  expect(document.querySelector('.cat-sparkle')).toBeNull()
  await vi.waitFor(() => expect(pose()).toBe('sit'), { timeout: 3000 })
})

test('a personal best adds sparkles', async () => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  await mount(<Cat phase="done" paused={false} cheer="best" />)
  await vi.waitFor(() => expect(document.querySelectorAll('.cat-sparkle').length).toBeGreaterThan(0), { timeout: 3000 })
})

test('beating your usual speed sends it dashing across the bar, then sparkles if it is also a best', async () => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  await mount(
    <section className="pane w-150">
      <div className="statusbar">
        <span>Ln 1, Col 1</span>
        <Cat phase="done" paused={false} cheer="fastBest" />
        <span>UTF-8</span>
      </div>
    </section>,
  )
  await vi.waitFor(() => expect(pose()).toBe('dash'))
  expect(document.querySelector('.cat-speed')).not.toBeNull()
  await vi.waitFor(() => expect(document.querySelectorAll('.cat-sparkle').length).toBeGreaterThan(0), { timeout: 4000 })
})
