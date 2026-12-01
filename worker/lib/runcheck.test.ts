/**
 * The server's check of a submitted run, on every snippet of every language:
 * honest runs (as the game records them) pass, and forged or inhuman ones
 * don't. Uses the build's snippet data files, as the Worker does.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { LANGUAGES } from '../../src/languages'
import { honestRun, onePerLength } from '../../src/test/harness'
import { ENGINE_VERSION, replayLog, resultOf, type LogEntry, type TypingAids } from '../../src/lib/runcore'
import { rulesOf, snippetFiles, type SnippetFile } from '../../src/lib/snippetfiles'
import { checkRun, humanProblem, type Claim, possibleSuggestion } from './runcheck'

const ON: TypingAids = { autoIndent: true, autoClose: true, autocomplete: true }
const OFF: TypingAids = { autoIndent: false, autoClose: false, autocomplete: false }
const snippets = LANGUAGES.flatMap((lang) => lang.snippets.map((s) => [`${lang.id}/${s.name}`, lang, s] as const))

let files: Map<string, SnippetFile>
beforeAll(async () => {
  files = new Map((await snippetFiles(LANGUAGES)).map((f) => [`${f.language}/${f.name}`, f]))
})

/** A run as the game would submit it. */
function honest(key: string, aids: TypingAids, seed = 7) {
  const [, lang, s] = snippets.find(([k]) => k === key)!
  const run = honestRun(lang, s, aids, { seed })
  return { log: run.log, claim: run.result as Claim }
}

describe('honest runs pass', () => {
  // Every snippet with every aid on; with none, one snippet of each length per language.
  it.each(snippets)('%s', (key, lang, s) => {
    for (const aids of onePerLength(lang).includes(s) ? [ON, OFF] : [ON]) {
      const { log, claim } = honest(key, aids)
      const checked = checkRun(files.get(key)!, aids, log, claim, ENGINE_VERSION)
      expect(checked, JSON.stringify(aids)).toMatchObject({ ok: true })
      expect(Math.abs((checked.ok ? checked.run.wpm : NaN) - claim.wpm)).toBeLessThan(0.01)
    }
  })
})

describe('forged runs fail', () => {
  const key = 'javascript/debounce.js'
  const fileOf = () => files.get(key) ?? [...files.values()].find((f) => f.language === 'javascript' && f.length === 'medium')!

  it('a log that is not the game’s shape', () => {
    const { claim } = honest(fileOf().language + '/' + fileOf().name, OFF)
    for (const bad of [null, [], 'kkk', [['x', 1]], [['k', 'ab', 5]], [['k', 'é', 5]], [['k', 'a', -5]], [['b', 2, 5]], [['m', 'up', 5]]]) {
      expect(checkRun(fileOf(), OFF, bad, claim, ENGINE_VERSION)).toEqual({ ok: false, reason: 'invalid-log' })
    }
  })

  it('a suggestion accepted with autocomplete off, or one spanning lines', () => {
    const f = fileOf()
    const { log, claim } = honest(`${f.language}/${f.name}`, OFF)
    const withInsert: LogEntry[] = [['a', 0, 'const', 5], ...log]
    expect(checkRun(f, OFF, withInsert, claim, ENGINE_VERSION)).toEqual({ ok: false, reason: 'invalid-log' })
    expect(checkRun(f, ON, [['a', 0, f.code, 5]], claim, ENGINE_VERSION)).toEqual({ ok: false, reason: 'invalid-log' })
  })

  it('keystrokes that don’t finish the snippet, or a result they don’t give', () => {
    const f = fileOf()
    const { log, claim } = honest(`${f.language}/${f.name}`, OFF)
    expect(checkRun(f, OFF, log.slice(0, -5), claim, ENGINE_VERSION)).toEqual({ ok: false, reason: 'not-finished' })
    expect(checkRun(f, OFF, log, { ...claim, wpm: claim.wpm + 20 }, ENGINE_VERSION)).toEqual({ ok: false, reason: 'result-mismatch' })
    expect(checkRun(f, OFF, log, { ...claim, accuracy: 100, wpm: claim.wpm }, ENGINE_VERSION)).toMatchObject(
      claim.accuracy > 99 ? { ok: true } : { ok: false, reason: 'result-mismatch' },
    )
  })

  // The exploit found by the property tests (src/lib/runlog.property.test.ts): an accepted
  // suggestion that starts past the caret jumped it there, so a short honest stretch plus one
  // insert at the end "finished" the snippet, faster than typing all of it.
  it.each([
    ['at the end of the snippet', (code: string) => code.length],
    ['past the end', (code: string) => code.length + 5],
    ['ahead of the caret, inside the snippet', (code: string) => code.length - 1],
  ])('a suggestion that starts past the caret: %s', (_, start) => {
    const lang = LANGUAGES.find((l) => l.id === 'python')!
    const s = lang.snippets.find((x) => x.name === 'Stack.py') ?? lang.snippets.find((x) => x.length === 'long')!
    const f = files.get(`python/${s.name}`)!
    const { log } = honest(`python/${s.name}`, ON, 1)
    let keys = 0
    const cut = log.findIndex((e) => e[0] === 'k' && ++keys === 80) + 1
    const forged: LogEntry[] = [...log.slice(0, cut), ['a', start(s.code), 'self', 120]]
    // The result the forged log gives, so the claim itself can't be what fails.
    const replayed = replayLog(s, ON, rulesOf(f, true), forged, ENGINE_VERSION)
    const claim = replayed.phase === 'done' ? (resultOf(replayed) as Claim) : { wpm: 0, rawWpm: 0, accuracy: 0, seconds: 0 }
    expect(checkRun(f, ON, forged, claim, ENGINE_VERSION)).toEqual({ ok: false, reason: 'skipped-text' })
  })

  /** A snippet, its data file, and the result a log replays to, claimed exactly so only the check itself can fail it. */
  const forge = (key: string, aids: TypingAids, build: (code: string, wordChar: RegExp) => LogEntry[]) => {
    const [, lang, s] = snippets.find(([k]) => k === key)!
    const f = files.get(key)!
    const rules = rulesOf(f, aids.autoClose)
    // Each insert starts at the caret, wherever auto-indent has put it.
    const log = build(s.code, new RegExp(f.wordChar)).reduce<LogEntry[]>((out, e) => {
      const caret = () => replayLog(s, aids, rules, out, ENGINE_VERSION).run.pos
      return [...out, e[0] === 'a' ? ['a', caret(), e[2], e[3]] : e]
    }, [])
    const replayed = replayLog(s, aids, rules, log, ENGINE_VERSION)
    expect(replayed.phase, `${lang.id}: the forged log finishes`).toBe('done')
    return { f, log, claim: resultOf(replayed) as Claim }
  }
  const NO_CLOSE: TypingAids = { autoIndent: true, autoClose: false, autocomplete: true }
  /** Suggestions only: every other character is typed. */
  const TYPED_ALL: TypingAids = { autoIndent: false, autoClose: false, autocomplete: true }

  // Round 2's exploit: type the first character of each line, accept the rest of the line as a
  // "suggestion". Only typed characters count, so 11 keys in 0.25 s scored 528 WPM, and too
  // few keys for the speed checks to start.
  // Languages whose suggestions are their own words and vocabulary turn it away for its shape;
  // with TypeScript's service (JavaScript), whose names are open, the 250 WPM cap does.
  it.each([
    ['python/read_config.py', 'impossible-suggestion'],
    ['python/Stack.py', 'impossible-suggestion'],
    ['go/add.go', 'impossible-suggestion'],
    ['javascript/debounce.js', 'too-fast'],
    ['typescript/' + LANGUAGES.find((l) => l.id === 'typescript')!.snippets.find((x) => x.length === 'medium')!.name, 'too-fast'],
  ])('%s: the rest of each line accepted as one suggestion (%s)', (key, reason) => {
    const { f, log, claim } = forge(key, NO_CLOSE, (code) => {
      const out: LogEntry[] = []
      for (const line of code.split('\n')) {
        const lead = line.match(/^\s*/)![0].length
        if (line.length > lead) out.push(['k', line[lead], out.length ? 25 : 0])
        if (line.length > lead + 1) out.push(['a', 0, line.slice(lead + 1), 0])
        out.push(['k', '\n', 25])
      }
      return out.slice(0, -1)
    })
    expect(checkRun(f, NO_CLOSE, log, claim, ENGINE_VERSION)).toEqual({ ok: false, reason })
  })

  // TypeScript's service offers names no word rule allows: a literal type's members with their
  // quotes, an object key with a space. Accepting one by mistake and deleting it again is an
  // honest run.
  it.each(['"GET"', '"POST"', "'a b'"])('a service language: %s accepted by mistake, then deleted', (text) => {
    const key = 'javascript/debounce.js'
    const [, , s] = snippets.find(([k]) => k === key)!
    const f = files.get(key)!
    const rules = rulesOf(f, TYPED_ALL.autoClose)
    const { log } = honest(key, TYPED_ALL)
    const caret = (upTo: LogEntry[]) => replayLog(s, TYPED_ALL, rules, upTo, ENGINE_VERSION).run.pos
    // Partway in, after a typed key: accept the item there, then backspace over what it inserted.
    const at = log.findIndex((e, i) => i > log.length / 3 && e[0] === 'k' && e[1] === ' ') + 1
    const before = log.slice(0, at)
    const accepted: LogEntry = ['a', caret(before), text, 300]
    const inserted = caret([...before, accepted]) - caret(before)
    expect(inserted).toBeGreaterThan(0)
    const undo = Array.from({ length: inserted }, (): LogEntry => ['b', 0, 150])
    const forged = [...before, accepted, ...undo, ...log.slice(at)]
    const replayed = replayLog(s, TYPED_ALL, rules, forged, ENGINE_VERSION)
    expect(replayed.run.typed.join('')).toBe(s.code)
    const claim = resultOf(replayed) as Claim
    expect(checkRun(f, TYPED_ALL, forged, claim, ENGINE_VERSION)).toMatchObject({ ok: true })
  })

  // The same, a word at a time, typing what's between: each insert is a real word, but the few
  // keys typed come too fast.
  it('the rest of each word accepted as a suggestion, the keys between typed at speed', () => {
    const { f, log, claim } = forge('python/Stack.py', TYPED_ALL, (code, wordChar) => {
      const out: LogEntry[] = []
      let i = 0
      while (i < code.length) {
        let j = i + 1
        if (wordChar.test(code[i])) while (j < code.length && wordChar.test(code[j])) j++
        out.push(['k', code[i], out.length ? 25 : 0])
        if (j > i + 1) out.push(['a', 0, code.slice(i + 1, j), 0])
        i = j
      }
      return out
    })
    expect(checkRun(f, TYPED_ALL, log, claim, ENGINE_VERSION)).toEqual({ ok: false, reason: 'too-fast' })
  })

  // Round 2's other exploit: under 50 keys, no speed check started at all.
  it('a short snippet typed far faster than a person can', () => {
    const { f, log, claim } = forge('javascript/user.js', OFF, (code) => [...code].map((ch, i): LogEntry => ['k', ch, i === 0 ? 0 : 16 + ((i * 7) % 15)]))
    expect(claim.wpm).toBeGreaterThan(500)
    expect(checkRun(f, OFF, log, claim, ENGINE_VERSION)).toEqual({ ok: false, reason: 'too-fast' })
  })

  it('a log for another snippet', () => {
    const f = fileOf()
    const other = [...files.values()].find((x) => x.language === 'python' && x.length === f.length)!
    const { log, claim } = honest(`${other.language}/${other.name}`, OFF)
    expect(checkRun(f, OFF, log, claim, ENGINE_VERSION)).toMatchObject({ ok: false })
  })

  it('under 75% accuracy', () => {
    const f = fileOf()
    // Each character preceded by a wrong key fixed with backspace: 50% accuracy.
    const log: LogEntry[] = []
    for (const ch of f.code) log.push(['k', ch === 'x' ? 'y' : 'x', 60 + (log.length % 7) * 9], ['b', 0, 70 + (log.length % 5) * 11], ['k', ch, 80 + (log.length % 3) * 13])
    const r = resultOf(replayLog({ name: f.name, code: f.code, length: f.length }, OFF, rulesOf(f, false), log, ENGINE_VERSION))
    expect(r.accuracy).toBeLessThan(75)
    expect(checkRun(f, OFF, log, { wpm: r.wpm, rawWpm: r.rawWpm, accuracy: r.accuracy, seconds: r.seconds }, ENGINE_VERSION)).toEqual({ ok: false, reason: 'low-accuracy' })
  })
})

describe('inhuman typing fails', () => {
  /** Keys at the given gaps, cycling. */
  const keys = (n: number, gap: (i: number) => number): LogEntry[] => Array.from({ length: n }, (_, i) => ['k', 'a', i === 0 ? 0 : gap(i)])
  let seed = 3
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31

  it('passes human-like typing, fast and slow', () => {
    expect(humanProblem(keys(300, () => 60 + rand() * 120))).toBeNull()
    // A very fast typist: ~160 WPM with bursts.
    expect(humanProblem(keys(300, (i) => (i % 4 === 0 ? 20 : 60) + rand() * 60))).toBeNull()
    // A few rolled keys close together.
    expect(humanProblem(keys(300, (i) => (i % 10 < 3 ? 5 : 90 + rand() * 60)))).toBeNull()
  })

  it('long bursts of near-simultaneous keys', () => {
    expect(humanProblem(keys(100, (i) => (i > 40 && i < 60 ? 3 : 90 + rand() * 60)))).toBe('too-fast')
  })

  it('a sustained speed beyond about 250 WPM', () => {
    // 400 WPM: 30 ms a key, with variation.
    expect(humanProblem(keys(300, () => 20 + rand() * 20))).toBe('too-fast')
  })

  it('a machine-even rhythm', () => {
    expect(humanProblem(keys(200, () => 100))).toBe('too-even')
    expect(humanProblem(keys(200, () => 98 + rand() * 4))).toBe('too-even')
  })

  it('a pause splits the run, so the time away isn’t typing', () => {
    const log: LogEntry[] = [...keys(60, () => 80 + rand() * 60), ['p', 10], ['r', 3000], ...keys(60, () => 80 + rand() * 60)]
    expect(humanProblem(log)).toBeNull()
  })
})

describe('the shape of an accepted suggestion', () => {
  const cobol = '[\\w-]'
  const asm = '[\\w.]'
  const plain = '\\w'
  it.each([
    ['WS-TOTAL', cobol, true],
    ['runs-on', plain, true],
    ['#items', plain, true],
    ['@playwright/test', plain, true],
    ['rax.lo', asm, true],
    ['a--b', cobol, true],
    ['a--b', plain, false],
    ['-a', plain, false],
    ['a-', plain, false],
    ['a b', plain, false],
    ['f(x)', plain, false],
    ['', plain, false],
    ['#', plain, false],
    ['@', '[\\w@]', true],
  ])('%s with %s: %s', (text, wordChar, ok) => {
    expect(possibleSuggestion(text, wordChar)).toBe(ok)
  })

  // A pattern that backtracks took minutes on this (the Worker's CPU pinned by one submission).
  it('decides an 80-character crafted suggestion at once, where word characters include a joiner', () => {
    const crafted = 'a-'.repeat(39) + 'a!'
    for (const wordChar of [cobol, asm]) {
      const started = performance.now()
      expect(possibleSuggestion(crafted.replace(/-/g, wordChar === asm ? '.' : '-'), wordChar)).toBe(false)
      expect(performance.now() - started).toBeLessThan(50)
    }
  })
})
