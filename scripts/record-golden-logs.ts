/**
 * Records the golden logs (src/lib/golden-logs.json, checked by
 * src/lib/golden.test.ts): short pieces of code typed through the real reducer
 * with typos, backspaces, word deletes, an accepted suggestion, auto-close
 * moves, a pause and the once-a-second ticks, each with the run it replays to.
 *
 *   node scripts/visual/run.mjs scripts/record-golden-logs.ts   (npm run record:golden)
 *
 * The recordings are deterministic, so rerunning rewrites the file unchanged.
 * Only ever append: a new engine version adds fixtures of its own at the end
 * (the typist's random gaps run on from the fixtures before). Never re-record
 * an existing fixture to make the test pass: a difference means the engine's
 * behaviour changed, which needs a new ENGINE_VERSION (src/lib/runcore.ts).
 */
import { writeFileSync } from 'node:fs'
import { LANGUAGES } from '../src/languages'
import { init, reducer, type Action, type TestState } from '../src/lib/typing'
import { encodeLog, engineOptions, replayLog, resultOf, type TypingAids } from '../src/lib/runcore'
import { snippetRules } from '../src/lib/runlog'
import { lengthOf } from '../src/languages/types'
import { compactPairs } from '../src/lib/snippetfiles'

const OUT = 'src/lib/golden-logs.json'

type Step =
  | { keys: string }
  | { back: number }
  | { word: true }
  | { move: 'right' | 'end' | 'down' }
  | { insert: string; at: number }
  | { pause: number }

let seed = 11
const rand = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648
  return seed / 2147483648
}

function record(name: string, about: string, langId: string, code: string, aids: TypingAids, engine: number, steps: Step[]) {
  const lang = LANGUAGES.find((l) => l.id === langId)!
  const rules = snippetRules(lang, code)
  const snippet = { name, code, length: lengthOf(code.length) }
  let s: TestState = init(snippet, { ...engineOptions(aids, rules, engine), suggest: null }, 0)
  let now = 1000
  let nextTick = 0
  const go = (a: Action) => {
    s = reducer(s, a)
  }
  const advance = (ms: number) => {
    const target = now + ms
    if (s.phase === 'running' && !s.pausedAt) {
      if (!nextTick) nextTick = s.startedAt + 1000
      while (nextTick <= target) {
        go({ type: 'tick', now: nextTick })
        nextTick += 1000
      }
    }
    now = target
  }
  const gap = () => 70 + Math.floor(rand() * 90)
  for (const st of steps) {
    if ('keys' in st) {
      for (const ch of st.keys) {
        go({ type: 'key', ch, now })
        advance(gap())
      }
    } else if ('back' in st) {
      for (let i = 0; i < st.back; i++) {
        go({ type: 'back', word: false, now })
        advance(gap())
      }
    } else if ('word' in st) {
      go({ type: 'back', word: true, now })
      advance(gap())
    } else if ('move' in st) {
      go({ type: 'move', dir: st.move, now })
      advance(gap())
    } else if ('insert' in st) {
      go({ type: 'insert', start: st.at, text: st.insert, now })
      advance(gap())
    } else {
      go({ type: 'pause', now })
      now += st.pause
      go({ type: 'resume', now })
      nextTick = now + 1000
      advance(gap())
    }
  }
  if (s.phase !== 'done') throw new Error(`${name} did not finish at ${s.run.pos}/${code.length}: ${JSON.stringify(code.slice(s.run.pos))}`)
  const log = encodeLog(s.log)
  // The replay, as the test will do it.
  const r = replayLog(snippet, aids, rules, log, engine)
  const result = resultOf(r)
  const CODES: Record<string, string> = { ok: 'o', bad: 'x', auto: 'a', pending: 'p', skipped: 's' }
  return {
    name,
    about,
    engine,
    snippet,
    rules: { pairs: compactPairs(rules.pairs!), wordChar: rules.wordChar },
    aids,
    log,
    expected: {
      result,
      pos: r.run.pos,
      keystrokes: r.run.keystrokes,
      correctKeystrokes: r.run.correctKeystrokes,
      completions: r.run.completions,
      states: r.run.states.map((x) => (x ? CODES[x] : '.')).join(''),
      typed: r.run.typed.map((c) => c ?? null),
      completed: r.run.completed.map((c) => (c ? 1 : 0)).join(''),
      missed: r.run.missed,
    },
  }
}

const ALL: TypingAids = { autoIndent: true, autoClose: true, autocomplete: true }

const js = `const total = items.reduce((sum, item) => sum + item.price, 0)
console.log(total)`
const swift = `@MainActor
func load() {
  print("hi")
}`
const cobol = `       MOVE WS-TOTAL TO WS-OUT.`
const python = `def area(w, h):
    return w * h`

const fixtures = [
  record('reduce.js', 'Auto-close with the closer typed over and moved past, a typo fixed with Backspace, and an accepted suggestion', 'javascript', js, ALL, 2, [
    { keys: 'const tp' },
    { back: 1 },
    { keys: 'otal = ite' },
    // Accepted "items" where "ite" was typed.
    { insert: 'items', at: 14 },
    { keys: '.reduce((sum, item) => sum + item.pricw' },
    { back: 1 },
    { keys: 'e, 0' },
    // The two closers auto-close inserted: one typed over, one moved past.
    { keys: ')' },
    { move: 'right' },
    { keys: '\nconsole.log(total' },
    { move: 'end' },
  ]),
  record('actor.swift', 'Engine 1: Ctrl+Backspace stops at Swift’s @ (it deleted [\\w$] in every language)', 'swift', swift, ALL, 1, [
    { keys: '@MainAx' },
    { word: true },
    { keys: 'MainActor\nfunc load() {\nprint("hi' },
    { move: 'right' },
    { move: 'right' },
    { keys: '\n}' },
  ]),
  record('actor.swift', 'Engine 2: Ctrl+Backspace deletes Swift’s @ with the word', 'swift', swift, ALL, 2, [
    { keys: '@MainAx' },
    { word: true },
    { keys: '@MainActor\nfunc load() {\nprint("hi' },
    { move: 'right' },
    { move: 'right' },
    { keys: '\n}' },
  ]),
  record('move.cbl', 'Engine 2: Ctrl+Backspace deletes a COBOL name with its hyphen; a typo left in', 'cobol', cobol, ALL, 2, [
    { keys: 'MOVE WS-TOX' },
    { word: true },
    { keys: 'WS-TOTAL TO WS-OVT.' },
  ]),
  record('area.py', 'Auto-indent, a pause, typos fixed and left, no auto-close or autocomplete', 'python', python, { autoIndent: true, autoClose: false, autocomplete: false }, 2, [
    { keys: 'def arae' },
    { back: 2 },
    { keys: 'ea(w, h):\n' },
    { pause: 4000 },
    { keys: 'retrun w * h' },
  ]),
  // Engine 1 for the runs above that don't depend on word characters: version 1's typing, moves and suggestions.
  record('reduce.js', 'Engine 1: auto-close typed over and moved past, a typo fixed, an accepted suggestion, and a word delete', 'javascript', js, ALL, 1, [
    { keys: 'const tp' },
    { back: 1 },
    { keys: 'otal = ite' },
    { insert: 'items', at: 14 },
    { keys: '.redcu' },
    { word: true },
    { keys: 'reduce((sum, item) => sum + item.pricw' },
    { back: 1 },
    { keys: 'e, 0' },
    { keys: ')' },
    { keys: '\nconsole.log(total' },
    { move: 'end' },
  ]),
  record('area.py', 'Engine 1: auto-indent and auto-close, a pause, typos fixed and left', 'python', python, { autoIndent: true, autoClose: true, autocomplete: false }, 1, [
    { keys: 'def arae' },
    { back: 2 },
    { keys: 'ea(w, h' },
    { move: 'right' },
    { keys: ':\n' },
    { pause: 4000 },
    { keys: 'retrun w * h' },
  ]),
]

const pretty = '[\n' + fixtures.map((f) => '  {\n' + Object.entries(f).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n  }').join(',\n') + '\n]\n'
writeFileSync(OUT, pretty)
console.log(fixtures.map((f) => `${f.name} v${f.engine}: ${JSON.stringify(f.expected.result)} ${f.expected.states}`).join('\n'))
