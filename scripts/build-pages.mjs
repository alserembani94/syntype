// Writes the site's pages after `vite build`: dist/index.html and one page per
// language (dist/python.html, served at /python), each with its own title,
// description, canonical URL, link preview tags and structured data, and an
// intro, FAQ and language list in the HTML itself, readable before any script
// runs. Also writes dist/sitemap.xml and dist/robots.txt, and the snippet data
// files the server replays submitted runs against (src/lib/snippetfiles.ts). Everything comes from
// src/seo/site.ts and the language list, loaded through Vite (the languages
// import their snippets with ?raw, which only Vite understands).
import crypto from 'node:crypto'
import fs from 'node:fs'
import { reactAriaStyles } from './react-aria-styles.mjs'
import { BUDGET, firstLoad, laterLoad, OVER_BUDGET_HELP, overBudget } from './size-budget.mjs'
import path from 'node:path'
import { createServer } from 'vite'

// The logo's paths, read from BrandMark so there's one copy (docs/brand.md).
const [MARK_CAT, MARK_PROMPT] = [...fs.readFileSync('src/components/composites/brand-mark.tsx', 'utf8').matchAll(/^const \w+ =\s*'([^']+)'/gm)].map((m) => m[1])
const markSvg = (size = 'size-8', cat = 'fill-primary', prompt = 'fill-primary-foreground') =>
  `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" class="${size} shrink-0 overflow-visible"><path class="${cat}" d="${MARK_CAT}"/><path class="${prompt}" d="${MARK_PROMPT}"/></svg>`
const MARK = markSvg()

// `--out <dir>` writes into another build's folder (the visual checks build into .visual/dist-<variant>/).
const outArg = process.argv.indexOf('--out')
if (outArg > 0 && !process.argv[outArg + 1]) throw new Error('Usage: node scripts/build-pages.mjs [--out <dir>]')
const dist = outArg > 0 ? process.argv[outArg + 1] : 'dist'
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' })
let seo, LANGUAGES, snippetData, policies, brand, sprite, THEMES
try {
  seo = await server.ssrLoadModule('/src/seo/site.ts')
  policies = await server.ssrLoadModule('/src/seo/policies.ts')
  brand = await server.ssrLoadModule('/src/seo/brand.ts')
  sprite = await server.ssrLoadModule('/src/components/cat/sprite.ts')
  ;({ THEMES } = await server.ssrLoadModule('/src/themes/index.ts'))
  ;({ LANGUAGES } = await server.ssrLoadModule('/src/languages/index.ts'))
  snippetData = await server.ssrLoadModule('/src/lib/snippetfiles.ts')
} finally {
  await server.close()
}

const template = fs.readFileSync(path.join(dist, 'index.html'), 'utf8')
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const between = (html, name, content) => {
  const re = new RegExp(`<!-- ${name}:start -->[\\s\\S]*?<!-- ${name}:end -->`)
  if (!re.test(html)) throw new Error(`index.html has no <!-- ${name}:start --> … <!-- ${name}:end --> block`)
  return html.replace(re, `<!-- ${name}:start -->\n${content}\n    <!-- ${name}:end -->`)
}

const head_ = (page) => head(page)
function head(page) {
  const image = `${seo.SITE_URL}${seo.OG_IMAGE.path}`
  const data = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: seo.SITE_NAME,
    url: page.url,
    description: page.description,
    applicationCategory: 'EducationalApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript',
    inLanguage: 'en',
    image,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  }
  return [
    `<title>${esc(page.title)}</title>`,
    `<meta name="description" content="${esc(page.description)}" />`,
    `<link rel="canonical" href="${page.url}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${seo.SITE_NAME}" />`,
    `<meta property="og:title" content="${esc(page.title)}" />`,
    `<meta property="og:description" content="${esc(page.description)}" />`,
    `<meta property="og:url" content="${page.url}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:width" content="${seo.OG_IMAGE.width}" />`,
    `<meta property="og:image:height" content="${seo.OG_IMAGE.height}" />`,
    `<meta property="og:image:alt" content="${esc(seo.OG_IMAGE.alt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(page.title)}" />`,
    `<meta name="twitter:description" content="${esc(page.description)}" />`,
    `<meta name="twitter:image" content="${image}" />`,
    // "</" can't appear inside the script, or it would end it early.
    `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`,
  ]
    .map((l) => `    ${l}`)
    .join('\n')
}

const faq = [
  [
    'How is WPM counted?',
    'Correct characters you typed yourself, divided by five, per minute. Text you accept from a suggestion or that the editor inserts for you counts toward a separate code speed, not your WPM.',
  ],
  [
    'Can I turn the editor help off?',
    'Yes. Auto-indent, auto-close and autocomplete each have a switch, and personal bests are kept apart depending on whether auto-close and autocomplete were on.',
  ],
  [
    'Can I share my score?',
    'Yes. On the results screen, the share button (or S) makes a square image of your run in your theme: speed, accuracy, language, snippet, the typing aids that were on and the date. Share it from your device, copy it to paste into a post, or download it. The image is made in your browser and never uploaded.',
  ],
  [
    'Can I change the code font?',
    'Yes. Settings (the gear, or Ctrl+,) has twelve code fonts, from JetBrains Mono and Fira Code to pixel fonts such as Press Start 2P and Monocraft, and three code sizes. Only the font you choose is downloaded, and it never changes your score.',
  ],
  [
    'Who is Syncat, the cat in the status bar?',
    'Syncat is a small pixel cat that keeps you company. It naps while you type and never reacts to your keys or mistakes; between runs it wanders and grooms, and on your results it celebrates, dashing across the bar when you beat your usual speed (worked out from the run history on your device). You can pet it, and turn it off in Settings.',
  ],
  [
    'Is it free? Do I need an account?',
    'It is free, and you can play without an account: everything runs in your browser, and your settings, personal bests and run history stay on your device. Signing in with GitHub or Google is optional, and only gives you a name for the leaderboards.',
  ],
]

/**
 * What the site is, written into each page for search engines and link previews. Once the app
 * runs it's hidden (.app-ready on <html>) and opens as a dialog (AboutDialog adds .open).
 */
const ABOUT = {
  section:
    'mx-auto mt-16 max-w-230 border-t pt-7 text-sm leading-relaxed text-muted-foreground max-sm:mt-10 in-[.app-ready]:not-[.open]:hidden [&.open]:m-0 [&.open]:max-w-none [&.open]:border-0 [&.open]:p-0',
  h2: 'm-0 mb-2 font-display text-xl font-bold tracking-tight text-foreground [.open_&]:pr-10',
  intro: 'm-0 mb-6 max-w-prose',
  columns: 'grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-8 max-sm:grid-cols-1 max-sm:gap-5 [.open_&]:grid-cols-2 max-sm:[.open_&]:grid-cols-1',
  h3: 'm-0 mb-2.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase',
  dt: 'font-semibold text-foreground',
  dd: 'mx-0 mt-0.5 mb-3.5',
  rules: 'mt-3 mb-0 text-sm',
  rule: 'text-primary',
  list: 'm-0 list-none columns-2 gap-x-5 p-0',
  item: 'mb-1 break-inside-avoid',
  link: 'border-b text-foreground no-underline hover:border-primary hover:text-primary aria-[current=page]:border-transparent aria-[current=page]:text-primary',
}
function about(page) {
  const links = LANGUAGES.map((l) => {
    const here = l.id === page.languageId ? ' aria-current="page"' : ''
    return `          <li class="${ABOUT.item}"><a class="${ABOUT.link}" href="/${l.id}"${here}>${esc(l.name)} typing test</a></li>`
  }).join('\n')
  const qa = faq.map(([q, a]) => `          <dt class="${ABOUT.dt}">${esc(q)}</dt>\n          <dd class="${ABOUT.dd}">${esc(a)}</dd>`).join('\n')
  const rules = [...policies.policyPages(), brand.brandPage].map((p) => `<a class="${ABOUT.rule}" href="${p.path}">${esc(p.label)}</a>`).join(' · ')
  return `    <section class="${ABOUT.section}" id="about" aria-labelledby="about-heading">
      <h2 id="about-heading" class="${ABOUT.h2}">${esc(page.heading)}</h2>
      <p class="${ABOUT.intro}">${esc(page.intro)}</p>
      <div class="${ABOUT.columns}">
        <div>
          <h3 class="${ABOUT.h3}">Questions</h3>
          <dl class="m-0">
${qa}
          </dl>
          <p class="${ABOUT.rules}">${rules}</p>
        </div>
        <nav aria-label="Languages">
          <h3 class="${ABOUT.h3}">Typing tests by language</h3>
          <ul class="${ABOUT.list}">
${links}
          </ul>
        </nav>
      </div>
    </section>`
}

// Each language's own file (rules and snippets, src/languages/catalog.ts) and the files it imports
// (a framework track's base language), from Vite's manifest, so a page can fetch the language it
// starts in alongside the app's script instead of after it. The manifest isn't deployed.
const manifestFile = path.join(dist, '.vite', 'manifest.json')
const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'))
fs.rmSync(path.join(dist, '.vite'), { recursive: true })
const inEntry = new Set()
;(function walk(key) {
  if (inEntry.has(key)) return
  inEntry.add(key)
  for (const k of manifest[key].imports ?? []) walk(k)
})('index.html')
// A language another one imports statically (TypeScript imports JavaScript) becomes a shared chunk,
// listed by its chunk name rather than its source path.
function languageKey(id) {
  const key = manifest[`src/languages/${id}/index.ts`] ? `src/languages/${id}/index.ts` : Object.keys(manifest).find((k) => k.startsWith(`_${id}-`))
  if (!key) throw new Error(`No file for the language ${id} in Vite's manifest`)
  return key
}
const languageFiles = Object.fromEntries(
  LANGUAGES.map((l) => {
    const files = []
    ;(function walk(key) {
      if (inEntry.has(key) || files.includes(`./${manifest[key].file}`)) return
      for (const k of manifest[key].imports ?? []) walk(k)
      files.push(`./${manifest[key].file}`)
    })(languageKey(l.id))
    return [l.id, files]
  }),
)
const preload = (files) => files.map((f) => `    <link rel="modulepreload" crossorigin href="${f}" />`).join('\n')
/** A language page preloads its language; the others, the language the app will start in (src/lib/address.ts). */
function languageBlock(page, { query = false } = {}) {
  if (page.languageId) return preload(languageFiles[page.languageId])
  return `    <script id="language-boot">
      try {
        var files = ${JSON.stringify(languageFiles)}
        var id = ${query ? "new URLSearchParams(location.search).get('lang')" : 'null'}
        if (!files[id]) id = JSON.parse(localStorage.getItem('syntype:language'))
        if (!files[id]) id = ${JSON.stringify(LANGUAGES[0].id)}
        files[id].forEach(function (f) {
          var l = document.createElement('link')
          l.rel = 'modulepreload'
          l.crossOrigin = ''
          l.href = f
          document.head.appendChild(l)
        })
      } catch (e) {}
    </script>`
}

const pages = seo.allPages(LANGUAGES)
for (const page of pages) {
  let html = between(template, 'seo', head(page))
  html = between(html, 'about', about(page))
  html = between(html, 'language', languageBlock(page, { query: page.path === '/leaderboard' }))
  fs.writeFileSync(path.join(dist, page.file), html)
}
// The personal board: personal content kept on the device, so not indexed and not in the sitemap.
{
  const runs = seo.RUNS_PAGE
  const home = pages[0]
  let html = between(template, 'seo', [`    <title>${esc(runs.title)}</title>`, `    <meta name="robots" content="noindex" />`].join('\n'))
  html = between(html, 'about', about(home))
  html = between(html, 'language', languageBlock(runs, { query: true }))
  fs.writeFileSync(path.join(dist, runs.file), html)
}
// Settings: the app on its settings view; nothing to index.
{
  const settings = seo.SETTINGS_PAGE
  const home = pages[0]
  let html = between(template, 'seo', [`    <title>${esc(settings.title)}</title>`, `    <meta name="robots" content="noindex" />`].join('\n'))
  html = between(html, 'about', about(home))
  html = between(html, 'language', languageBlock(settings))
  fs.writeFileSync(path.join(dist, settings.file), html)
}
// The privacy and fair-play pages: plain reading, no app (src/seo/policies.ts). Styled with the
// design system's utility classes, written here; src/styles/app.css scans this file for them.
const LINK = 'text-primary underline underline-offset-4 hover:decoration-2'
const inline = (text) => esc(text).replace(/\[([^\]]+)\]\((https:[^)\s]+)\)/g, (_, words, href) => `<a class="${LINK}" href="${href}" rel="noreferrer">${words}</a>`)
/** The app header's nav links (src/blocks/Header.tsx), as plain links. */
const NAV_LINK =
  'inline-flex h-8 items-center rounded-lg px-2.5 text-sm font-medium text-muted-foreground no-underline outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:bg-accent aria-[current=page]:text-primary'
/** A plain page (policies, brand): the site's header and nav, then `main`'s inner HTML. */
function staticHtml(page, all, main) {
  // The site's head (styles, fonts, saved theme), without the app's scripts.
  const head = between(template, 'seo', head_(page))
    .match(/<head>[\s\S]*<\/head>/)[0]
    .replace(/\s*<script type="module"[^>]*><\/script>/g, '')
    .replace(/\s*<link rel="modulepreload"[^>]*>/g, '')
  const nav = [{ path: '/', label: 'Typing test' }, { path: '/leaderboard', label: 'Leaderboards' }, ...all.map((p) => ({ path: p.path, label: p.label }))]
    .map((l) => `<a class="${NAV_LINK}" href="${l.path}"${l.path === page.path ? ' aria-current="page"' : ''}>${esc(l.label)}</a>`)
    .join('\n          ')
  return `<!doctype html>
<html lang="en">
  ${head}
  <body>
    <div class="mx-auto grid max-w-3xl gap-6 leading-relaxed">
      <header class="flex flex-wrap items-center gap-3 sm:gap-5">
        <a class="flex items-center gap-2.5 text-foreground no-underline" href="/">${MARK}<span class="font-display text-3xl font-bold tracking-tight text-shadow-glow">Syn<span class="text-primary">type</span></span></a>
        <nav aria-label="Site" class="flex flex-wrap gap-1 rounded-lg border bg-card p-1">
          ${nav}
        </nav>
      </header>
      <main class="grid gap-6">
        <h1 class="m-0 mt-2 font-display text-4xl font-bold tracking-tight text-balance">${esc(page.heading)}</h1>
        <p class="m-0 text-lg">${esc(page.intro)}</p>
${main}
      </main>
    </div>
  </body>
</html>
`
}
function policyHtml(page, all) {
  const sections = page.sections
    .map((sec) => {
      const blocks = []
      let list = []
      const flush = () => {
        if (list.length) blocks.push(`<ul class="m-0 grid list-disc gap-1 pl-5">${list.map((i) => `<li>${inline(i)}</li>`).join('')}</ul>`)
        list = []
      }
      for (const line of sec.body) {
        if (line.startsWith('- ')) {
          list.push(line.slice(2))
        } else {
          flush()
          blocks.push(`<p class="m-0">${inline(line)}</p>`)
        }
      }
      flush()
      return `      <section class="grid gap-2.5 border-t pt-4">\n        <h2 class="m-0 font-display text-xl font-bold tracking-tight">${esc(sec.heading)}</h2>\n        ${blocks.join('\n        ')}\n      </section>`
    })
    .join('\n')
  return staticHtml(page, all, sections)
}

// The brand page (src/seo/brand.ts): the same plain shell, with drawings from the mark's paths and the cat's sprite.
const BRAND = {
  section: 'grid gap-4 border-t pt-4',
  h2: 'm-0 font-display text-xl font-bold tracking-tight',
  h3: 'm-0 text-sm font-semibold',
  tile: 'grid place-items-center gap-3 rounded-lg border bg-card p-5 text-center',
  caption: 'm-0 text-sm text-muted-foreground',
}
const brandSection = (heading, body) => `      <section class="${BRAND.section}">\n        <h2 class="${BRAND.h2}">${esc(heading)}</h2>\n        ${body}\n      </section>`
/** One of Syncat's frames as pixels, in the theme's colours, with the heart above it when asked. */
function catSvg(frame, heart) {
  const p = sprite.framePaths(frame)
  const h = heart ? `<path class="fill-primary" d="${sprite.gridPath(sprite.HEART, 9, -6)}"/>` : ''
  return `<svg viewBox="-2 -7 20 20" aria-hidden="true" focusable="false" shape-rendering="crispEdges" class="size-24"><path class="fill-card" d="${p.f}"/><path class="fill-muted-foreground" d="${p.o}"/><path class="fill-primary" d="${p.e}"/>${h}</svg>`
}
/** A swatch's class from its role in Syntype Dark, written out whole so Tailwind finds it. */
const SWATCH = { primary: 'bg-primary', card: 'bg-card', background: 'bg-background' }
function brandHtml(page, all) {
  const themeName = (id) => THEMES.find((t) => t.id === id)?.name ?? id
  const logo = [
    `<div class="grid gap-4 sm:grid-cols-2">
          <figure class="${BRAND.tile} m-0">${markSvg('size-24')}<figcaption class="${BRAND.caption}"><b class="text-foreground">Flat mark.</b> The header, the browser tab, the home screen, promo images. Reads down to 16 px.</figcaption></figure>
          <figure class="${BRAND.tile} m-0"><img src="/brand/syntype-logo.svg" width="112" height="112" alt="" /><figcaption class="${BRAND.caption}"><b class="text-foreground">Detailed logo.</b> The same key with depth and light, for large uses only: 96 px and up.</figcaption></figure>
        </div>`,
    `<p class="m-0">A keycap shaped like a cat’s head, with a terminal prompt on it: typing, code and Syncat in one mark. On the site it takes the theme’s colours, as the “type” in the name does.</p>`,
    `<div class="grid gap-3 sm:grid-cols-4">
          ${brand.THEME_SHOWCASE.map((id) => `<div data-syntype-theme="${id}" class="flex items-center justify-center gap-2 rounded-lg border bg-background p-4 text-foreground">${markSvg('size-6')}<span class="font-display font-bold tracking-tight">Syn<span class="text-primary">type</span></span></div>`).join('\n          ')}
        </div>
        <p class="${BRAND.caption}">In ${brand.THEME_SHOWCASE.map((id) => esc(themeName(id))).join(', ')}.</p>`,
    `<div class="grid gap-4 sm:grid-cols-2">
          <figure class="${BRAND.tile} m-0"><div class="rounded-md border border-dashed border-input-border p-6">${markSvg('size-24')}</div><figcaption class="${BRAND.caption}"><b class="text-foreground">Clear space.</b> Keep a quarter of the mark’s width free on every side. Beside the name, the gap is a third of its width.</figcaption></figure>
          <figure class="${BRAND.tile} m-0"><div class="flex items-end gap-4">${['size-4', 'size-6', 'size-8', 'size-12'].map((s) => markSvg(s)).join('')}</div><figcaption class="${BRAND.caption}"><b class="text-foreground">Sizes.</b> The flat mark from 16 px; the detailed logo from 96 px.</figcaption></figure>
        </div>`,
    `<h3 class="${BRAND.h3}">Please don’t</h3>
        <ul class="m-0 grid list-none gap-3 p-0 sm:grid-cols-4">
          <li class="${BRAND.tile}"><span class="flex h-16 items-center">${markSvg('size-12 scale-x-150')}</span><span class="${BRAND.caption}">✗ Stretch or squash it</span></li>
          <li class="${BRAND.tile}"><span class="flex h-16 items-center">${markSvg('size-12', 'fill-chart-3', 'fill-background')}</span><span class="${BRAND.caption}">✗ Give it other colours</span></li>
          <li class="${BRAND.tile}"><span class="flex h-16 items-center">${markSvg('size-12', 'fill-none stroke-primary stroke-2', 'fill-primary')}</span><span class="${BRAND.caption}">✗ Outline it</span></li>
          <li class="${BRAND.tile}"><span class="flex h-16 items-center"><img src="/brand/syntype-logo.svg" width="20" height="20" alt="" /></span><span class="${BRAND.caption}">✗ Use the detailed logo small</span></li>
        </ul>`,
  ].join('\n        ')
  const colours = `<p class="m-0">Outside the site, the mark wears Syntype Dark’s colours.</p>
        <ul class="m-0 grid list-none gap-3 p-0 sm:grid-cols-3">
          ${brand.BRAND_COLOURS.map((c) => `<li class="grid gap-2 rounded-lg border bg-card p-3"><span data-syntype-theme="dark" class="block h-16 rounded-md border ${SWATCH[c.role]}"></span><b>${esc(c.name)}</b><code class="font-mono text-sm">${c.hex}</code><span class="${BRAND.caption}">${esc(c.use)}</span></li>`).join('\n          ')}
        </ul>`
  const type = `<ul class="m-0 grid list-none gap-3 p-0">
          ${brand.BRAND_FONTS.map((f) => `<li class="grid gap-1 rounded-lg border bg-card p-4"><span class="font-${f.role} text-2xl${f.role === 'display' ? ' font-bold tracking-tight' : ''}">${esc(f.sample)}</span><span class="${BRAND.caption}"><b class="text-foreground">${esc(f.name)}.</b> ${esc(f.use)}</span></li>`).join('\n          ')}
        </ul>`
  const syncat = `<p class="m-0">Syncat is the small pixel cat on the status bar. It keeps players company and isn’t part of the logo.</p>
        <ul class="m-0 grid list-none gap-3 p-0 grid-cols-2 sm:grid-cols-4">
          ${brand.SYNCAT_POSES.map((c) => `<li class="${BRAND.tile}">${catSvg(c.frame, 'heart' in c && c.heart)}<span class="${BRAND.caption}">${esc(c.label)}</span></li>`).join('\n          ')}
        </ul>`
  const voice = `<ul class="m-0 grid list-none gap-3 p-0">
          ${brand.VOICE.map((v) => `<li class="grid gap-1 rounded-lg border bg-card p-4"><b>${esc(v.rule)}</b><span>✓ ${esc(v.yes)}</span><span class="text-muted-foreground">✗ ${esc(v.no)}</span></li>`).join('\n          ')}
        </ul>`
  const imagery = `<figure class="m-0 grid gap-2"><img class="h-auto w-full rounded-lg border" src="${seo.OG_IMAGE.path}" width="${seo.OG_IMAGE.width}" height="${seo.OG_IMAGE.height}" alt="${esc(seo.OG_IMAGE.alt)}" /><figcaption class="${BRAND.caption}">The link preview: the detailed logo, the name and real code in a Syntype theme. Promo images follow the same pattern, with a real snippet in the app’s own colours.</figcaption></figure>`
  const downloads = `<p class="m-0">Use these to write about Syntype or link to it, as they are.</p>
        <ul class="m-0 grid list-disc gap-1 pl-5">
          ${brand.DOWNLOADS.map((d) => `<li><a class="${LINK}" href="${d.file}" download>${esc(d.label)}</a> <span class="text-muted-foreground">${esc(d.note)}</span></li>`).join('\n          ')}
        </ul>`
  const main = [
    brandSection('Logo', logo),
    brandSection('Colours', colours),
    brandSection('Type', type),
    brandSection('Syncat', syncat),
    brandSection('Voice', voice),
    brandSection('Imagery', imagery),
    brandSection('Downloads', downloads),
  ].join('\n')
  return staticHtml(page, all, main)
}
const policyList = policies.policyPages()
const staticPages = [...policyList, brand.brandPage]
for (const page of policyList) fs.writeFileSync(path.join(dist, page.file), policyHtml(page, staticPages))
fs.writeFileSync(path.join(dist, brand.brandPage.file), brandHtml(brand.brandPage, staticPages))
fs.writeFileSync(path.join(dist, 'sitemap.xml'), seo.sitemapXml([...pages, ...staticPages]))
// One file per snippet, and an index of the current ones.
const files = await snippetData.snippetFiles(LANGUAGES)
const dataDir = path.join(dist, snippetData.SNIPPET_DATA_PATH)
fs.mkdirSync(dataDir, { recursive: true })
for (const f of files) fs.writeFileSync(path.join(dataDir, `${f.fingerprint}.json`), JSON.stringify(f))
fs.writeFileSync(path.join(dataDir, 'index.json'), JSON.stringify(files.map(({ fingerprint, language, name, length }) => ({ fingerprint, language, name, length }))))
fs.writeFileSync(path.join(dist, 'robots.txt'), seo.robotsTxt())
// The Content Security Policy (public/_headers): only our own scripts, Turnstile,
// and the inline code the built pages actually contain, by hash.
// Enforced: every page type was checked on the live site in report-only mode first (Nov 2026).
const CSP_ENFORCED = true
const hashOf = (text) => `'sha256-${crypto.createHash('sha256').update(text).digest('base64')}'`
const decode = (v) =>
  v
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
const inlineScripts = new Set()
const inlineHandlers = new Set()
for (const file of fs.readdirSync(dist).filter((f) => f.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(dist, file), 'utf8')
  for (const m of html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (!/type="application\/ld\+json"/.test(m[1]) && m[2].trim()) inlineScripts.add(hashOf(m[2]))
  }
  for (const m of html.matchAll(/\son[a-z]+="([^"]*)"/g)) inlineHandlers.add(hashOf(decode(m[1])))
}
const csp = [
  "default-src 'self'",
  // Cloudflare Web Analytics' beacon is injected by Cloudflare at its versioned address
  // (/beacon.min.js/v…), so the whole host is allowed; it reports to our own /cdn-cgi/rum.
  `script-src 'self' https://challenges.cloudflare.com https://static.cloudflareinsights.com ${[...inlineScripts].join(' ')}${inlineHandlers.size ? ` 'unsafe-hashes' ${[...inlineHandlers].join(' ')}` : ''}`,
  // React Aria adds two fixed <style> elements at runtime (scripts/react-aria-styles.mjs); only those, by hash.
  `style-src 'self' https://fonts.googleapis.com ${reactAriaStyles().map(hashOf).join(' ')}`,
  // The three code fonts Google Fonts doesn't have are served from this site (src/lib/fonts.ts).
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self'",
  'frame-src https://challenges.cloudflare.com',
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')
const headersFile = path.join(dist, '_headers')
fs.writeFileSync(
  headersFile,
  fs.readFileSync(headersFile, 'utf8').replace('__CSP__', `${CSP_ENFORCED ? 'Content-Security-Policy' : 'Content-Security-Policy-Report-Only'}: ${csp}`),
)

console.log(
  `${dist}/: ${pages.length} pages, ${seo.RUNS_PAGE.file}, ${seo.SETTINGS_PAGE.file}, ${staticPages.map((p) => p.file).join(', ')}, sitemap.xml, robots.txt, ${files.length} snippet data files`,
)

// Last: the first-load budget (scripts/size-budget.mjs). Over it, the build fails, so it can't deploy.
const size = firstLoad(dist)
// A profiling build (PROFILE=1, npm run measure:renders) swaps in React's profiling build, about 5 KB
// more; it's never deployed, so the budget, which is about what visitors load, doesn't apply to it.
const profiling = !!process.env.PROFILE
const over = profiling ? [] : overBudget(size)
if (profiling) console.log(`first load (profiling build, not checked against the budget): ${size.js} KB JS, ${size.css} KB CSS (gzip)`)
else if (over.length) {
  console.error(`\n${over.join('\n')}\n${OVER_BUDGET_HELP}\n`)
  process.exit(1)
} else console.log(`first load: ${size.js} of ${BUDGET.js} KB JS, ${size.css} of ${BUDGET.css} KB CSS (gzip)`)
// And what loads later, reported, not limited: the chunks loaded on demand, the TypeScript worker, admin-only code.
const later = laterLoad(dist)
const lazyKb = Math.round(later.lazy.reduce((t, [, kb]) => t + kb, 0) * 10) / 10
console.log(
  `later: ${later.lazy.length} chunks on demand, ${lazyKb} KB (largest ${later.lazy
    .slice(0, 3)
    .map(([f, kb]) => `${f} ${kb}`)
    .join(', ')}); TypeScript worker ${later.worker} KB; admin-only ${later.adminOnly} KB (gzip)`,
)
