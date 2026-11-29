// Builds dist-languages/index.html: every language's settings, rules and
// snippets on one page, read from the code (src/languages/spec.ts) and
// docs/languages.md, and published as the languages artifact. Rebuild and
// republish it whenever a language is added or changed.
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { createServer } from 'vite'
import { addedDate, formatDate } from './language-dates.mjs'

const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' })
let specs
try {
  const { LANGUAGES } = await server.ssrLoadModule('/src/languages/index.ts')
  const { CATEGORIES } = await server.ssrLoadModule('/src/languages/types.ts')
  const { describeLanguage, readLanguageDoc } = await server.ssrLoadModule('/src/languages/spec.ts')
  const doc = readLanguageDoc(fs.readFileSync('docs/languages.md', 'utf8'))
  const order = (l) => CATEGORIES.indexOf(l.category)
  specs = [...LANGUAGES].sort((a, b) => order(a) - order(b)).map((l) => describeLanguage(l, doc, addedDate(l.id)))
} finally {
  await server.close()
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const code = (s) => `<code>${esc(s)}</code>`
const list = (items, empty = 'none') => (items.length ? items.map(code).join(' ') : `<span class="none">${empty}</span>`)
const md = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>')
const commit = execSync('git rev-parse --short HEAD').toString().trim()
const today = new Date().toISOString().slice(0, 10)
const sections = [...new Set(specs.map((s) => s.section))]
const counts = (s) => ['short', 'medium', 'long', 'extended'].map((len) => s.snippets.filter((x) => x.length === len).length)
const totalSnippets = specs.reduce((t, s) => t + s.snippets.length, 0)
const added = (s) => (s.added ? formatDate(s.added) : 'not committed yet')
const suggestionsSummary = (s) => (s.suggestions.service ? `${s.suggestions.service} service` : s.suggestions.packs.length ? `${s.suggestions.packs.length} vocabulary ${s.suggestions.packs.length === 1 ? 'pack' : 'packs'}` : 'keywords and typed words')

const overview = `
<div class="scroll"><table class="overview">
<thead><tr><th>Language</th><th>Section</th><th>Ext</th><th>Indent</th><th class="num">Line</th><th>Suggestions</th><th class="num">S · M · L · E</th><th>Added</th></tr></thead>
<tbody>${specs
  .map(
    (s) => `<tr data-section="${esc(s.section)}"><td><a href="#${s.id}">${esc(s.name)}</a></td><td>${esc(s.section)}</td><td>${code('.' + s.extension)}</td><td>${esc(s.indent)}</td><td class="num">${s.maxLineLength}</td><td>${esc(suggestionsSummary(s))}</td><td class="num">${counts(s).join(' · ')}</td><td>${esc(added(s))}</td></tr>`,
  )
  .join('')}</tbody></table></div>`

const pairRow = (p) => `<li>${code(p.pair)}${p.notIn.length ? ` <span class="muted">not in ${p.notIn.map((w) => w + 's').join(' or ')}</span>` : ''}</li>`
const rule = (r) => `<li class="rule ${r.applies}"><span class="mark" aria-hidden="true">${r.applies === 'yes' ? '✓' : r.applies === 'no' ? '–' : '~'}</span><span>${esc(r.rule)}${r.note ? ` <span class="muted">· ${esc(r.note)}</span>` : ''}</span><span class="sr">${r.applies === 'yes' ? 'applies' : r.applies === 'no' ? 'does not apply' : 'applies with an exception'}</span></li>`

const entry = (s) => {
  const [short, medium, long, extended] = counts(s)
  const h = s.highlight
  const g = s.suggestions
  return `
<article id="${s.id}" data-section="${esc(s.section)}">
  <header class="entry-head">
    <h2>${esc(s.name)}</h2>
    <p class="chips"><span class="chip">${esc(s.section)}</span><span class="chip mono">.${esc(s.extension)}</span>${s.basedOn ? `<span class="chip">built on ${esc(s.basedOn)}</span>` : ''}${s.symbolic ? '<span class="chip">symbolic</span>' : ''}<a class="chip link" href="https://syntype.vercel.my/${s.id}">/${s.id}</a></p>
    <p class="added">${s.added ? `Added ${esc(added(s))}` : 'Not committed yet'}</p>
  </header>
  <p class="style">${md(s.style?.style ?? '')}</p>
  <p class="covers"><span class="label">Covers</span> ${md(s.style?.covers ?? '')}</p>
  ${s.aliases.length ? `<p class="covers"><span class="label">Also found as</span> ${list(s.aliases)}</p>` : ''}
  <div class="specs">
    <section><h3>Formatting</h3><dl>
      <dt>Indent</dt><dd>${esc(s.indent)}</dd>
      <dt>Longest line</dt><dd>${s.maxLineLength} columns</dd>
    </dl></section>
    <section><h3>Auto-close</h3><ul class="pairs">${s.autoClose.map(pairRow).join('')}</ul><p class="source">${md(s.autoCloseSource ?? '')}</p></section>
    <section><h3>Highlighting</h3><dl>
      ${h.commands ? `<dt>Commands</dt><dd>${list(Object.keys(h.commands))}</dd>` : `<dt>Keywords</dt><dd>${h.keywords}${h.caseInsensitive ? ' <span class="muted">any case</span>' : ''}</dd><dt>Types</dt><dd>${h.types}</dd>`}
      <dt>Comments</dt><dd>${list(h.comments)}</dd>
      <dt>Strings</dt><dd>${list(h.strings)}</dd>
    </dl></section>
    <section><h3>Suggestions</h3><dl>
      <dt>Source</dt><dd>${g.service ? `${esc(g.service)}'s language service, in a worker` : 'keywords, typed words and vocabulary packs'}</dd>
      <dt>Word characters</dt><dd>${code(g.wordChar)}</dd>
      <dt>Member lists after</dt><dd>${list(g.memberTriggers)}</dd>
      ${g.service ? `<dt>Asks the service after</dt><dd>${list(g.triggerCharacters)}</dd>` : ''}
      <dt>Commit characters</dt><dd>${list(g.commitCharacters)}</dd>
    </dl>
    ${g.packs.length ? `<ul class="packs">${g.packs.map((p) => `<li><span>${esc(p.name)} <span class="muted">${p.words} words</span></span><span class="when">${p.switchedOnBy ? `when the snippet matches ${code(p.switchedOnBy)}` : 'always on'}</span></li>`).join('')}</ul>` : ''}
    </section>
    <section class="rules"><h3>Rules</h3><ul>${s.rules.map(rule).join('')}</ul></section>
  </div>
  <details><summary>${s.snippets.length} snippets <span class="muted">${short} short · ${medium} medium · ${long} long · ${extended} extended</span></summary>
    <ul class="snippets">${s.snippets.map((x) => `<li><span class="mono">${esc(x.name)}</span><span class="len ${x.length}">${x.length}</span><span class="num muted">${x.characters} chars</span></li>`).join('')}</ul>
  </details>
</article>`
}

const html = `<title>Syntype Languages</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700&family=IBM+Plex+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;600&display=swap">
<style>
/* One column: header, section filter, overview table, then one entry per language in picker order. */
:root {
  --page: #eef0f4; --paper: #ffffff; --ink: #1b2130; --muted: #5b6375; --rule: #dbdfe7; --soft: #f4f5f8;
  --brand: #a9500f; --brand-soft: #fbeadb; --yes: #1d7a4a; --no: #8a90a0; --adj: #8a5a00;
  --display: 'Bricolage Grotesque', 'IBM Plex Sans', system-ui, sans-serif;
  --body: 'IBM Plex Sans', system-ui, sans-serif;
  --mono: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace;
}
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {
  --page: #12151c; --paper: #1a1e27; --ink: #e6e8ee; --muted: #a2a9b8; --rule: #2d3340; --soft: #20252f;
  --brand: #f0a462; --brand-soft: #3a2a1c; --yes: #6fd3a0; --no: #7c8393; --adj: #e2b45c; color-scheme: dark } }
:root[data-theme="dark"] {
  --page: #12151c; --paper: #1a1e27; --ink: #e6e8ee; --muted: #a2a9b8; --rule: #2d3340; --soft: #20252f;
  --brand: #f0a462; --brand-soft: #3a2a1c; --yes: #6fd3a0; --no: #7c8393; --adj: #e2b45c; color-scheme: dark }
* { box-sizing: border-box; }
body { background: var(--page); color: var(--ink); font: 15px/1.55 var(--body); }
.wrap { max-width: 1040px; margin: 0 auto; padding-block: 36px 80px; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); display: grid; gap: 28px; }
.wrap > * { min-width: 0; }
h1, h2, h3 { margin: 0; text-wrap: balance; }
h1 { font: 700 2.4rem/1.1 var(--display); letter-spacing: -0.02em; }
h1 span { color: var(--brand); }
h2 { font: 700 1.5rem/1.2 var(--display); letter-spacing: -0.01em; }
h3 { font: 600 0.72rem var(--mono); text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
p { margin: 0; }
code, .mono { font-family: var(--mono); font-size: 0.86em; }
code { background: var(--soft); border: 1px solid var(--rule); border-radius: 4px; padding: 0 4px; white-space: pre-wrap; word-break: break-word; }
a { color: var(--brand); text-underline-offset: 3px; }
a:focus-visible, button:focus-visible, summary:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; border-radius: 4px; }
.muted, .none { color: var(--muted); }
.none { font-style: italic; }
.lede { color: var(--muted); max-width: 68ch; }
.meta { font: 0.8rem var(--mono); color: var(--muted); }
.filters { display: flex; flex-wrap: wrap; gap: 8px; }
.filters button { font: 500 0.85rem var(--body); color: var(--ink); background: var(--paper); border: 1px solid var(--rule); border-radius: 999px; padding: 5px 13px; cursor: pointer; min-height: 32px; }
.filters button:hover { border-color: var(--brand); }
.filters button[aria-pressed="true"] { background: var(--brand-soft); border-color: var(--brand); color: var(--brand); }
.scroll { overflow-x: auto; background: var(--paper); border: 1px solid var(--rule); border-radius: 10px; }
table { border-collapse: collapse; width: 100%; font-size: 0.88rem; }
th { text-align: left; font: 600 0.7rem var(--mono); text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); padding: 10px 12px; border-bottom: 1px solid var(--rule); white-space: nowrap; }
td { padding: 8px 12px; border-bottom: 1px solid var(--rule); white-space: nowrap; }
td code { white-space: nowrap; word-break: normal; }
tr:last-child td { border-bottom: 0; }
.num { text-align: right; font-variant-numeric: tabular-nums; }
.entries { display: grid; gap: 20px; }
article { background: var(--paper); border: 1px solid var(--rule); border-radius: 12px; padding: 22px; display: grid; gap: 12px; scroll-margin-top: 16px; }
article > * { min-width: 0; }
.entry-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px 16px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { font-size: 0.78rem; border: 1px solid var(--rule); border-radius: 999px; padding: 1px 10px; color: var(--muted); }
.chip.link { color: var(--brand); text-decoration: none; }
.chip.link:hover { border-color: var(--brand); }
.style { max-width: 75ch; }
.added { font: 0.8rem var(--mono); color: var(--muted); flex-basis: 100%; }
.label { font: 600 0.7rem var(--mono); text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); margin-right: 6px; }
.specs { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr)); gap: 12px; margin-top: 4px; }
.specs section { background: var(--soft); border-radius: 8px; padding: 12px 14px; display: grid; gap: 8px; align-content: start; min-width: 0; }
dl { margin: 0; display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 12px; font-size: 0.88rem; }
dt { color: var(--muted); }
dd { margin: 0; min-width: 0; }
ul { margin: 0; padding: 0; list-style: none; }
.pairs { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 4px 12px; font-size: 0.88rem; }
.source { font-size: 0.8rem; color: var(--muted); }
.packs { display: grid; gap: 6px; font-size: 0.84rem; border-top: 1px solid var(--rule); padding-top: 8px; }
.packs li { display: grid; gap: 2px; }
.packs .when { color: var(--muted); font-size: 0.8rem; }
.rules ul { display: grid; gap: 3px; font-size: 0.86rem; }
.rule { display: grid; grid-template-columns: 1.2em 1fr; gap: 6px; }
.rule .mark { font-weight: 700; text-align: center; }
.rule.yes .mark { color: var(--yes); } .rule.no .mark { color: var(--no); } .rule.adjusted .mark { color: var(--adj); }
.rule.no > span:nth-child(2) { color: var(--muted); }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
details { border-top: 1px solid var(--rule); padding-top: 10px; }
summary { cursor: pointer; font-weight: 600; }
.snippets { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr)); gap: 4px 20px; margin-top: 10px; font-size: 0.86rem; }
.snippets li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 10px; align-items: baseline; padding: 3px 0; border-bottom: 1px dashed var(--rule); }
.snippets li > span:first-child { overflow-wrap: anywhere; }
.len { font: 0.72rem var(--mono); text-transform: uppercase; letter-spacing: 0.04em; }
.len.short { color: var(--yes); } .len.medium { color: var(--adj); } .len.long { color: var(--brand); } .len.extended { color: var(--ink); font-weight: 600; }
footer { font-size: 0.84rem; color: var(--muted); max-width: 75ch; }
@media (prefers-reduced-motion: no-preference) { html { scroll-behavior: smooth; } }
</style>
<div class="wrap">
  <header style="display:grid;gap:10px">
    <h1>Syntype <span>Languages</span></h1>
    <p class="lede">Every language in the game: how its snippets are written, what auto-closes, what's highlighted, where suggestions come from, and which of the rules R1–R9 it's held to. Read from the code and <code>docs/languages.md</code>.</p>
    <p class="meta">${specs.length} languages · ${totalSnippets} snippets · built from ${commit} on ${today}</p>
  </header>
  <nav class="filters" aria-label="Filter by section">
    <button type="button" id="f-all" data-filter="" aria-pressed="true">All</button>
    ${sections.map((s, i) => `<button type="button" id="f-${i}" data-filter="${esc(s)}" aria-pressed="false">${esc(s)}</button>`).join('')}
  </nav>
  ${overview}
  <div class="entries">${specs.map(entry).join('')}</div>
  <footer>Rules: ✓ applies, ~ applies with an exception, – doesn't apply. They're defined in CLAUDE.md (Language rules) and checked for every language by <code>src/languages/conformance.test.ts</code>; this page lists which apply, the tests check them.</footer>
</div>
<script>
const buttons = [...document.querySelectorAll('[data-filter]')]
const items = [...document.querySelectorAll('[data-section]')]
for (const b of buttons) b.addEventListener('click', () => {
  const f = b.dataset.filter
  for (const x of buttons) x.setAttribute('aria-pressed', String(x === b))
  for (const el of items) el.hidden = !!f && el.dataset.section !== f
})
</script>
`

const out = 'dist-languages'
fs.mkdirSync(out, { recursive: true })
fs.writeFileSync(path.join(out, 'index.html'), html)
console.log(`${out}/index.html: ${specs.length} languages, ${totalSnippets} snippets, ${(html.length / 1024).toFixed(1)} KB`)
