/**
 * Settings (/settings) and the code font: picking a font applies and saves it,
 * index.html's boot script brings it back before the first paint on the next
 * visit, and every control on the page works by keyboard.
 */
import { afterEach, expect, test, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import indexHtml from '../../index.html?raw'
import { mount } from '@/test/mount'
import { applyCodeFont, CODE_FONTS } from '../lib/fonts'
import { SettingsView } from './SettingsView'
import { ThemePicker } from './ThemePicker'

const root = document.documentElement
const style = (name: string) => root.style.getPropertyValue(name)

afterEach(() => {
  applyCodeFont('jetbrains-mono', 'medium')
  localStorage.clear()
  for (const name of ['--code-font', '--code-fit', '--code-grid', '--code-scale']) root.style.removeProperty(name)
  root.removeAttribute('data-code-italic')
})

test('the fonts: twelve, each with a way to load it (Google Fonts, or files of our own) and an honest italic', () => {
  expect(CODE_FONTS).toHaveLength(12)
  expect(new Set(CODE_FONTS.map((f) => f.id)).size).toBe(12)
  for (const f of CODE_FONTS.slice(1)) expect(!!f.google !== !!f.faces, f.name).toBe(true)
  for (const f of CODE_FONTS.filter((f) => f.google)) expect(f.google!.split(':')[0].replace(/\+/g, ' '), f.name).toBe(f.name)
  // A font with files of its own has the italic it claims.
  for (const f of CODE_FONTS.filter((f) => f.faces))
    expect(
      f.faces!.some((x) => x.style === 'italic'),
      f.name,
    ).toBe(f.italic)
})

test('applying a font sets the editor’s variables, loads only that font and saves it for the boot script', () => {
  applyCodeFont('press-start-2p', 'large')
  expect(style('--code-font')).toContain('"Press Start 2P"')
  expect(style('--code-fit')).toBe('0.6')
  expect(style('--code-grid')).toBe('4px')
  expect(style('--code-scale')).toBe('1.125')
  expect(root.getAttribute('data-code-italic')).toBe('no')
  expect(document.querySelector('link[data-code-font="press-start-2p"]')?.getAttribute('href')).toContain('family=Press+Start+2P')
  expect(document.querySelector('link[data-code-font="fira-code"]')).toBeNull()
  expect(JSON.parse(localStorage.getItem('syntype:codeFont')!)).toBe('press-start-2p')

  applyCodeFont('monocraft', 'medium')
  expect([...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Monocraft')).toBe(true)
  expect(root.hasAttribute('data-code-italic')).toBe(false)
  expect(style('--code-scale')).toBe('')

  // Back to the default: nothing for the boot script to do.
  applyCodeFont('jetbrains-mono', 'medium')
  expect(style('--code-font')).toBe('')
  expect(JSON.parse(localStorage.getItem('syntype:codeFontBoot')!)).toBeNull()
})

test('the boot script in index.html brings a saved font back before the app runs', () => {
  applyCodeFont('fira-code', 'small')
  const saved = localStorage.getItem('syntype:codeFontBoot')
  for (const name of ['--code-font', '--code-scale']) root.style.removeProperty(name)
  root.removeAttribute('data-code-italic')
  document.querySelectorAll('link[data-code-font]').forEach((l) => l.remove())
  localStorage.setItem('syntype:codeFontBoot', saved!)

  const boot = indexHtml.match(/<script id="theme-boot">([\s\S]*?)<\/script>/)![1]
  new Function(boot)()
  expect(style('--code-font')).toContain('"Fira Code"')
  expect(style('--code-scale')).toBe('0.875')
  expect(root.getAttribute('data-code-italic')).toBe('no')
  expect([...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => l.getAttribute('href')!.includes('family=Fira+Code'))).toBe(true)
})

test('the boot script only loads stylesheets from Google Fonts', () => {
  localStorage.setItem('syntype:codeFontBoot', JSON.stringify({ family: '"X"', name: 'X', href: 'https://example.com/evil.css', italic: true, scale: 1 }))
  const boot = indexHtml.match(/<script id="theme-boot">([\s\S]*?)<\/script>/)![1]
  new Function(boot)()
  expect(document.querySelector('link[href^="https://example.com"]')).toBeNull()
})

function settings(over: Partial<Parameters<typeof SettingsView>[0]> = {}) {
  const props = {
    sample: { name: 'hello.js', code: 'const greeting = "hi"\n// done\n', language: 'JavaScript', highlight: { keywords: ['const'] } as never },
    themeId: 'light',
    onTheme: vi.fn(),
    codeFont: 'jetbrains-mono',
    onCodeFont: vi.fn(),
    codeSize: 'medium' as const,
    onCodeSize: vi.fn(),
    smoothCaret: true,
    onSmoothCaret: vi.fn(),
    cat: true,
    onCat: vi.fn(),
    ghost: 'off' as const,
    onGhost: vi.fn(),
    online: true,
    history: Promise.resolve(null),
    ...over,
  }
  return { props, ui: <SettingsView {...props} /> }
}

test('Settings: a preview, then theme, font and size, the editor switches and the data on this device', async () => {
  const { ui } = settings()
  await mount(ui)
  await expect.element(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect.element(page.getByRole('region', { name: 'Preview' })).toBeVisible()
  for (const name of ['Theme', 'Code font', 'Editor', 'Ghost', 'Data on this device']) await expect.element(page.getByRole('heading', { name })).toBeVisible()
  await expect.element(page.getByRole('radiogroup', { name: 'Code font' })).toBeVisible()
  expect(page.getByRole('radiogroup', { name: 'Code font' }).getByRole('radio').all()).toHaveLength(12)
  await expect.element(page.getByText('This browser can’t store run history.')).toBeVisible()
})

test('Settings by keyboard: arrows choose a font, the size chips and switches answer Space', async () => {
  const { props, ui } = settings()
  await mount(ui)
  const fonts = page.getByRole('radiogroup', { name: 'Code font' })
  ;(fonts.getByRole('radio', { name: 'JetBrains Mono' }).element() as HTMLElement).focus()
  await userEvent.keyboard('{ArrowDown}')
  expect(props.onCodeFont).toHaveBeenLastCalledWith('fira-code')

  await page.getByText('Syntype Dark', { exact: true }).click()
  expect(props.onTheme).toHaveBeenLastCalledWith('dark')

  await page.getByRole('radio', { name: 'large' }).click()
  expect(props.onCodeSize).toHaveBeenLastCalledWith('large')

  ;(page.getByRole('switch', { name: 'Syncat' }).element() as HTMLElement).focus()
  await userEvent.keyboard(' ')
  expect(props.onCat).toHaveBeenLastCalledWith(false)
})

test('the theme dialog is themes only, with a way to the rest of the settings', async () => {
  const onSettings = vi.fn()
  await mount(<ThemePicker currentId="light" onPreview={() => {}} onSelect={() => {}} onClose={() => {}} onSettings={onSettings} />)
  expect(document.querySelector('[role="switch"]')).toBeNull()
  await page.getByRole('button', { name: /More settings/ }).click()
  expect(onSettings).toHaveBeenCalled()
})

test.each([
  [390, 'phone', 3],
  [1280, 'desktop', 8],
])('the preview stays in view while the settings scroll (%i px, %s), with %i lines', async (width, _, lines) => {
  await page.viewport(width, 800)
  const code = Array.from({ length: 12 }, (_, i) => (i === 6 ? `// note ${i}` : `const v${i} = ${i}`)).join('\n')
  const { ui } = settings({ sample: { name: 'hello.js', code, language: 'JavaScript', highlight: { keywords: ['const'], comment: '//' } as never } })
  await mount(ui)
  const preview = page.getByRole('region', { name: 'Preview' }).element()
  expect(preview.querySelector('.gutter')!.textContent!.split('\n')).toHaveLength(lines)
  page.getByRole('heading', { name: 'Data on this device' }).element().scrollIntoView({ block: 'end' })
  await new Promise((r) => requestAnimationFrame(() => r(null)))
  const box = preview.getBoundingClientRect()
  expect(box.top).toBeGreaterThanOrEqual(0)
  expect(box.bottom).toBeLessThanOrEqual(window.innerHeight)
})

test('Ghost: one choice of what to race, the leader only where there is a leaderboard', async () => {
  const { props, ui } = settings()
  await mount(ui)
  const race = page.getByRole('radiogroup', { name: 'Ghost to race' })
  await expect.element(race).toBeVisible()
  expect(
    race
      .getByRole('radio')
      .all()
      .map((r) => r.element().textContent),
  ).toEqual(['off', 'your best', 'the leader'])
  await race.getByRole('radio', { name: 'your best' }).click()
  expect(props.onGhost).toHaveBeenCalledWith('best')
})

test('Ghost: without a leaderboard (the game artifact), a saved leader shows as your best, the one it races', async () => {
  const { ui } = settings({ online: false, ghost: 'leader' })
  await mount(ui)
  const race = page.getByRole('radiogroup', { name: 'Ghost to race' })
  expect(
    race
      .getByRole('radio')
      .all()
      .map((r) => r.element().textContent),
  ).toEqual(['off', 'your best'])
  await expect.element(race.getByRole('radio', { name: 'your best' })).toBeChecked()
})
