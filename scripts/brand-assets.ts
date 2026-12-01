/**
 * npm run brand:assets
 *
 * Makes the brand page's downloads in public/brand/ (src/seo/brand.ts,
 * DOWNLOADS) from their sources, so they never drift: the mark's SVG is the
 * favicon, the detailed logo's PNG is its SVG, and Syncat's image is drawn
 * from the game's own sprite in Syntype Dark's colours. Run it again after
 * changing the mark, the detailed logo or the sprite.
 */
import { copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { CELLS, framePaths, gridPath, HEART } from '../src/components/cat/sprite'

const OUT = 'public/brand'
copyFileSync('public/favicon.svg', `${OUT}/syntype-mark.svg`)

const css = (f: string) => pathToFileURL(resolve(f)).href
const TMP = resolve('scripts/.brand-render.html')
const syncat = () => {
  const cat = framePaths('wait', 0)
  // The cat in the middle, a heart above its head, on Night.
  const heart = gridPath(HEART, 9, -6)
  return `<svg viewBox="-12 -17 40 40" width="1080" height="1080" shape-rendering="crispEdges">
    <rect x="-12" y="-17" width="40" height="40" style="fill:var(--background)"/>
    <path style="fill:var(--card)" d="${cat.f}"/><path style="fill:var(--muted-foreground)" d="${cat.o}"/><path style="fill:var(--primary)" d="${cat.e}"/>
    <path style="fill:var(--primary)" d="${heart}"/>
  </svg>`
}

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1080 } })
  const shot = async (html: string, size: number, file: string) => {
    await page.setViewportSize({ width: size, height: size })
    writeFileSync(
      TMP,
      `<!doctype html><html data-syntype-theme="dark"><head><link rel="stylesheet" href="${css('src/design/primitives.css')}"><link rel="stylesheet" href="${css('src/themes/themes.css')}"><style>html,body{margin:0;background:transparent}svg,img{display:block;width:${size}px;height:${size}px}</style></head><body>${html}</body></html>`,
    )
    await page.goto(pathToFileURL(TMP).href)
    await page.screenshot({ path: `${OUT}/${file}`, omitBackground: true })
  }
  const svg = (f: string) => readFileSync(f, 'utf8')
  await shot(svg('public/favicon.svg'), 512, 'syntype-mark.png')
  await shot(svg(`${OUT}/syntype-logo.svg`), 1024, 'syntype-logo.png')
  await shot(syncat(), 1080, 'syncat.png')
} finally {
  await browser.close()
  rmSync(TMP, { force: true })
}
console.log(`${OUT}: syntype-mark.svg, syntype-mark.png, syntype-logo.png, syncat.png (${CELLS.w} × ${CELLS.h} sprite)`)
