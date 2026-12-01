/**
 * npm run check:csp [-- --no-build]
 *
 * Opens every kind of built page on the local site, served with the real
 * Content Security Policy from public/_headers, and fails on any violation the
 * browser reports. Run it after any change to how styles or scripts are built
 * or loaded (CLAUDE.md, Security headers). `npm run check:pages` runs it too,
 * on a build and server it shares with the controls and accessibility checks.
 */
import { chromium } from 'playwright'
import { BASE } from './config'
import { isEntry, runAlone } from './server'

const PAGES = ['/', '/python', '/runs', '/leaderboard', '/privacy', '/fair-play', '/brand', '/admin', '/admin/gallery']

/** The check, on the local server already running; true if it passed. */
export async function checkCsp(): Promise<boolean> {
  const violations: string[] = []
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    // Record every violation from the first moment, with where it came from and a sample of what was blocked.
    await page.addInitScript(() => {
      const seen: string[] = []
      ;(window as unknown as { __csp: string[] }).__csp = seen
      document.addEventListener('securitypolicyviolation', (e) =>
        seen.push(`${e.violatedDirective} ${e.blockedURI || ''} at ${e.sourceFile || 'the page'}:${e.lineNumber}:${e.columnNumber} sample: ${e.sample || '(none)'}`),
      )
    })
    page.on('console', (m) => {
      if (/Content Security Policy/i.test(m.text())) violations.push(`${page.url()}: ${m.text()}`)
    })
    for (const path of PAGES) {
      const res = await page.goto(BASE + path, { waitUntil: 'networkidle' })
      const csp = res?.headers()['content-security-policy']
      if (!csp) violations.push(`${path}: served without a Content-Security-Policy header`)
      // On the gallery, open a dialog too: React Aria adds a style element while an overlay locks scrolling.
      if (path === '/admin/gallery') {
        await page.getByRole('button', { name: 'Change name' }).click()
        await page.getByRole('dialog').waitFor()
        await page.keyboard.press('Escape')
        // The share dialog previews its image as a data: URL, drawn from a canvas.
        await page.getByRole('button', { name: 'Share score', exact: true }).first().click()
        await page.getByRole('dialog').getByRole('img').and(page.locator('img')).waitFor()
      }
      // And on a language page, the site's own overlays: the language picker, then About.
      if (path === '/python') {
        await page.keyboard.press('Control+Shift+L')
        await page.getByRole('dialog').waitFor()
        await page.keyboard.press('Escape')
        await page.getByRole('button', { name: 'About Syntype' }).click()
        await page.getByRole('dialog').waitFor()
        await page.keyboard.press('Escape')
      }
      // Violations seen by the page itself, with their source, including ones the console may not show.
      await page.waitForTimeout(500)
      const seen = await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)
      violations.push(...seen.map((v) => `${path}: ${v}`))
    }
  } finally {
    await browser.close()
  }
  if (violations.length) console.log(violations.join('\n'))
  else console.log(`${PAGES.length} pages, no Content Security Policy violations.`)
  return violations.length === 0
}

if (isEntry(import.meta.url)) await runAlone(checkCsp)
