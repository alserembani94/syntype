/**
 * The gallery renders, and passes axe's WCAG 2.2 A/AA rules in every theme
 * (design system step 9). Contrast failures known before the contrast round
 * are recorded in the snapshot beside this file: a new one fails the test,
 * and fixing one changes the snapshot (update it with -u, after review).
 */
import { describe, expect, test } from 'vitest'
import { page } from 'vitest/browser'
import { contrastFailures, nonContrastViolations } from '@/test/axe'
import { AXE_EXEMPTIONS } from '@/test/axeExemptions'
import { mount } from '@/test/mount'
import { GALLERY_THEMES } from './contents'
import { Gallery } from './Gallery'

describe.each(GALLERY_THEMES.map((t) => [t.id]))('%s', (theme) => {
  test('renders every group and passes axe', async () => {
    await mount(<Gallery />, theme)
    await expect.element(page.getByRole('heading', { name: 'Composites', level: 2 })).toBeVisible()
    expect(await nonContrastViolations([AXE_EXEMPTIONS.commandList])).toEqual([])
    expect(await contrastFailures()).toMatchSnapshot()
  })
})
