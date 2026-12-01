import { describe, expect, it } from 'vitest'
import { acceptCompletion, backspace, caretPosition, counts, createRun, isFinished, typeChar, type Run } from './engine'
import { summarize } from './stats'
import { LANGUAGES, getLanguage, pickSnippet } from '../languages'
import { parseSnippets } from '../languages/snippets'
import type { HighlightRules } from '../languages'
import { tokenize } from './tokenize'

const typeAll = (run: Run, text: string) => [...text].reduce(typeChar, run)

describe('in place (replays)', () => {
  const code = 'if (a) {\n  go();\n}'

  it('edits the arrays in place but still returns a new run, so "nothing changed" is still `next === prev`', () => {
    const start = createRun(code, { autoIndent: true, autoClose: false, inPlace: true })
    const next = typeChar(start, 'i')
    expect(next).not.toBe(start)
    expect(next.states).toBe(start.states)
    expect(backspace(createRun(code, { autoIndent: true, autoClose: false, inPlace: true }))).toEqual(
      createRun(code, { autoIndent: true, autoClose: false, inPlace: true }),
    )
    const atStart = createRun(code, { autoIndent: true, autoClose: false, inPlace: true })
    expect(backspace(atStart)).toBe(atStart)
  })

  it('gives the same run as copying', () => {
    const keys = 'if (x) {\n\b\bgo();\n}'
    const play = (inPlace: boolean) =>
      [...keys].reduce((r, k) => (k === '\b' ? backspace(r) : typeChar(r, k)), createRun(code, { autoIndent: true, autoClose: false, inPlace }))
    const { inPlace: _a, ...copied } = play(false)
    const { inPlace: _b, ...edited } = play(true)
    expect(edited).toEqual(copied)
  })

  it('keeps correctChars equal to counts(run).correct after every step', () => {
    const lang = getLanguage('javascript')
    for (const sn of lang.snippets) {
      let run = createRun(sn.code, { autoIndent: true, autoClose: false })
      let seed = 1
      const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
      for (let guard = 0; !isFinished(run) && guard < 20000; guard++) {
        const r = rand()
        if (r < 0.04) run = backspace(run, r < 0.01)
        else if (r < 0.06 && run.pos > 0) run = acceptCompletion(run, Math.max(0, run.pos - 2), 'xy')
        else run = typeChar(run, r < 0.09 ? '#' : run.chars[run.pos])
        expect(run.correctChars, sn.name).toBe(counts(run).correct)
      }
    }
  })

  it('leaves the game copying: an earlier state never changes', () => {
    const start = createRun(code, { autoIndent: true, autoClose: false })
    typeChar(start, 'x')
    expect(start.states.every((s) => s === undefined)).toBe(true)
  })
})

describe('engine', () => {
  const code = 'if (a) {\n  go();\n}'

  it('skips indentation after Enter when auto-indent is on', () => {
    const run = typeAll(createRun(code, { autoIndent: true, autoClose: false }), 'if (a) {\n')
    expect(run.chars[run.pos]).toBe('g')
    expect(run.states.slice(9, 11)).toEqual(['auto', 'auto'])
  })

  it('makes you type indentation when auto-indent is off', () => {
    const run = typeAll(createRun(code, { autoIndent: false, autoClose: false }), 'if (a) {\n')
    expect(run.chars[run.pos]).toBe(' ')
  })

  it('finishes a clean run with 100% accuracy and no auto chars counted', () => {
    const run = typeAll(createRun(code, { autoIndent: true, autoClose: false }), 'if (a) {\ngo();\n}')
    expect(isFinished(run)).toBe(true)
    expect(counts(run)).toMatchObject({ correct: code.length - 2, incorrect: 0 })
    const r = summarize(run, 6, [])
    expect(r.accuracy).toBe(100)
    expect(r.wpm).toBeCloseTo((code.length - 2) / 5 / 0.1)
  })

  it('records mistakes against the expected key, including symbols', () => {
    const run = typeAll(createRun('a;', { autoIndent: true, autoClose: false }), 'a:')
    expect(run.states).toEqual(['ok', 'bad'])
    expect(run.missed).toEqual({ ';': 1 })
    expect(run.symbolTotal).toBe(1)
    expect(run.symbolCorrect).toBe(0)
  })

  it('backspace from the start of an indented line goes back over the indent and newline', () => {
    let run = typeAll(createRun(code, { autoIndent: true, autoClose: false }), 'if (a) {\n')
    run = backspace(run)
    expect(run.pos).toBe(8)
    expect(run.states[9]).toBeUndefined()
  })

  it('backspace keeps keystroke history, so corrections still cost accuracy', () => {
    let run = typeAll(createRun('ab', { autoIndent: true, autoClose: false }), 'x')
    run = backspace(run)
    run = typeAll(run, 'ab')
    expect(counts(run)).toMatchObject({ correct: 2, incorrect: 0 })
    expect(run.keystrokes).toBe(3)
  })

  it('ctrl+backspace deletes the current word', () => {
    let run = typeAll(createRun('const value = 1', { autoIndent: true, autoClose: false }), 'const valu')
    run = backspace(run, true)
    expect(run.pos).toBe(6)
  })

  it('ctrl+backspace deletes the language’s own word characters, and only [\\w$] without them (engine version 1)', () => {
    const cobol = 'MOVE WS-TOTAL TO X.'
    const typed = (wordChar?: RegExp) => typeAll(createRun(cobol, { autoIndent: true, autoClose: false, wordChar }), 'MOVE WS-TOT')
    expect(backspace(typed(/[\w-]/), true).pos).toBe(5)
    expect(backspace(typed(), true).pos).toBe(8)
    const swift = '@MainActor'
    expect(backspace(typeAll(createRun(swift, { autoIndent: true, autoClose: false, wordChar: /[\w@]/ }), '@Main'), true).pos).toBe(0)
    expect(backspace(typeAll(createRun(swift, { autoIndent: true, autoClose: false }), '@Main'), true).pos).toBe(1)
  })

  it('reports line and column', () => {
    const run = typeAll(createRun(code, { autoIndent: true, autoClose: false }), 'if (a) {\ngo')
    expect(caretPosition(run)).toEqual({ line: 2, col: 5 })
  })
})

describe('languages', () => {
  it('gives a fallback for unknown language ids', () => {
    expect(getLanguage('nope')).toBe(LANGUAGES[0])
  })

  it('buckets snippets by length', () => {
    const [s] = parseSnippets('=== a.js\nconst a = 1;\n')
    expect(s).toEqual({ name: 'a.js', code: 'const a = 1;', length: 'short' })
  })

  it('falls back to any length when a language has none of the requested one', () => {
    const only = parseSnippets('=== a.js\nx;\n')
    expect(pickSnippet(only, 'long').name).toBe('a.js')
  })
})

describe('tokenize', () => {
  it('colours JavaScript keywords, strings, calls and numbers', () => {
    const code = 'const s = fn("x", 2); // done'
    const cls = tokenize(code, getLanguage('javascript').highlight)
    expect(cls[0]).toBe('kw')
    expect(cls[code.indexOf('fn')]).toBe('fn')
    expect(cls[code.indexOf('"')]).toBe('str')
    expect(cls[code.indexOf('2')]).toBe('num')
    expect(cls[code.indexOf('done')]).toBe('com')
  })

  it('works with another language\'s rules', () => {
    const python: HighlightRules = {
      keywords: ['def', 'return'],
      lineComments: ['#'],
      strings: ['"', "'"],
      multilineStrings: ['"""'],
    }
    const code = 'def f(x):\n    """Doc\n    more"""\n    return x  # out'
    const cls = tokenize(code, python)
    expect(cls[0]).toBe('kw')
    expect(cls[code.indexOf('more')]).toBe('str')
    expect(cls[code.indexOf('out')]).toBe('com')
    expect(cls[code.indexOf('return')]).toBe('kw')
  })
})
