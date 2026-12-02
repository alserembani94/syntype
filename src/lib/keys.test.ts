import { describe, expect, it, vi } from 'vitest'
import { handleKey, type KeyActions, type KeyEventLike, type KeyState } from './keys'

const key = (k: string, mods: Partial<Pick<KeyEventLike, 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>> = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
  // No DOM here: the key went to the page itself.
  target: null,
  preventDefault: vi.fn(),
})

const typing: KeyState = {
  typing: true,
  phase: 'running',
  chordPending: false,
  suggestOpen: false,
  enterAccepts: false,
  autoIndent: true,
  indentSize: 2,
  indentWithTabs: false,
}

function setup(state: Partial<KeyState> = {}) {
  const actions: KeyActions = {
    setChord: vi.fn(),
    toType: vi.fn(),
    openLanguage: vi.fn(),
    openTheme: vi.fn(),
    openSettings: vi.fn(),
    cycleGhost: vi.fn(),
    next: vi.fn(),
    retry: vi.fn(),
    type: vi.fn(),
    back: vi.fn(),
    move: vi.fn(),
    suggestNav: vi.fn(),
    accept: vi.fn(),
    dismiss: vi.fn(),
    focusInput: vi.fn(),
  }
  const press = (e: ReturnType<typeof key>) => (handleKey(e, { ...typing, ...state }, actions), e)
  return { actions, press }
}

describe('typing', () => {
  it('types a printable key and keeps focus in the editor', () => {
    const { actions, press } = setup()
    const e = press(key('a'))
    expect(actions.type).toHaveBeenCalledWith('a')
    expect(e.preventDefault).toHaveBeenCalled()
    expect(actions.focusInput).toHaveBeenCalled()
  })

  it('Enter types a new line; Backspace deletes, a word with Ctrl, Alt or ⌘', () => {
    const { actions, press } = setup()
    press(key('Enter'))
    expect(actions.type).toHaveBeenCalledWith('\n')
    press(key('Backspace'))
    expect(actions.back).toHaveBeenLastCalledWith(false)
    press(key('Backspace', { ctrlKey: true }))
    expect(actions.back).toHaveBeenLastCalledWith(true)
    press(key('Backspace', { altKey: true }))
    expect(actions.back).toHaveBeenLastCalledWith(true)
  })

  it('→, End and ↓ move past auto-closed text; with Shift or Alt they do nothing', () => {
    const { actions, press } = setup()
    press(key('ArrowRight'))
    press(key('End'))
    press(key('ArrowDown'))
    expect(vi.mocked(actions.move).mock.calls).toEqual([['right'], ['end'], ['down']])
    press(key('ArrowRight', { shiftKey: true }))
    press(key('End', { altKey: true }))
    expect(actions.move).toHaveBeenCalledTimes(3)
  })

  it('Tab types an indent only without auto-indent: spaces, or a tab for a tabs language', () => {
    const withAuto = setup()
    const e = withAuto.press(key('Tab'))
    expect(e.preventDefault).toHaveBeenCalled()
    expect(withAuto.actions.type).not.toHaveBeenCalled()

    const spaces = setup({ autoIndent: false, indentSize: 4 })
    spaces.press(key('Tab'))
    expect(vi.mocked(spaces.actions.type).mock.calls).toEqual([[' '], [' '], [' '], [' ']])

    const tabs = setup({ autoIndent: false, indentWithTabs: true })
    tabs.press(key('Tab'))
    expect(vi.mocked(tabs.actions.type).mock.calls).toEqual([['\t']])
  })

  it('leaves browser shortcuts and Esc alone', () => {
    const { actions, press } = setup()
    for (const e of [key('c', { ctrlKey: true }), key('v', { metaKey: true }), key('Escape'), key('F5')]) {
      expect(press(e).preventDefault).not.toHaveBeenCalled()
    }
    expect(actions.type).not.toHaveBeenCalled()
    expect(actions.focusInput).not.toHaveBeenCalled()
  })

  it('AltGr letters (Ctrl+Alt on Windows) still type', () => {
    const { actions, press } = setup()
    press(key('@', { ctrlKey: true, altKey: true }))
    expect(actions.type).toHaveBeenCalledWith('@')
  })
})

describe('the suggestion list', () => {
  it('takes ↑ ↓, Tab and Esc', () => {
    const { actions, press } = setup({ suggestOpen: true })
    press(key('ArrowDown'))
    press(key('ArrowUp'))
    expect(vi.mocked(actions.suggestNav).mock.calls).toEqual([[1], [-1]])
    press(key('Tab'))
    expect(actions.accept).toHaveBeenCalledTimes(1)
    press(key('Escape'))
    expect(actions.dismiss).toHaveBeenCalled()
    expect(actions.move).not.toHaveBeenCalled()
  })

  it('Enter accepts only when that changes the text (VS Code\'s "smart" Enter), else types a new line', () => {
    const smart = setup({ suggestOpen: true, enterAccepts: true })
    smart.press(key('Enter'))
    expect(smart.actions.accept).toHaveBeenCalled()
    expect(smart.actions.type).not.toHaveBeenCalled()

    const plain = setup({ suggestOpen: true, enterAccepts: false })
    plain.press(key('Enter'))
    expect(plain.actions.accept).not.toHaveBeenCalled()
    expect(plain.actions.type).toHaveBeenCalledWith('\n')
  })
})

describe('the results screen', () => {
  it('Enter is the next snippet and R retries; other keys do nothing', () => {
    const { actions, press } = setup({ phase: 'done' })
    press(key('Enter'))
    expect(actions.next).toHaveBeenCalled()
    press(key('R', { shiftKey: true }))
    expect(actions.retry).toHaveBeenCalledTimes(1)
    press(key('r', { ctrlKey: true }))
    expect(actions.retry).toHaveBeenCalledTimes(1)
    press(key('x'))
    expect(actions.type).not.toHaveBeenCalled()
  })
})

describe('shortcuts', () => {
  it('Ctrl+Enter is a new snippet, Ctrl+Shift+L the language picker, Ctrl+, Settings', () => {
    const { actions, press } = setup()
    expect(press(key('Enter', { ctrlKey: true })).preventDefault).toHaveBeenCalled()
    expect(actions.next).toHaveBeenCalled()
    press(key('L', { ctrlKey: true, shiftKey: true }))
    expect(actions.openLanguage).toHaveBeenCalled()
    press(key(',', { metaKey: true }))
    expect(actions.openSettings).toHaveBeenCalled()
    expect(actions.type).not.toHaveBeenCalled()
    expect(actions.setChord).toHaveBeenCalledWith(false)
  })

  it('Ctrl+K starts the two-step shortcut; T then opens the theme picker', () => {
    const first = setup()
    first.press(key('k', { ctrlKey: true }))
    expect(first.actions.setChord).toHaveBeenCalledWith(true)

    const second = setup({ chordPending: true })
    second.press(key('t'))
    expect(second.actions.openTheme).toHaveBeenCalled()
    expect(second.actions.setChord).toHaveBeenCalledWith(false)
    expect(second.actions.type).not.toHaveBeenCalled()
  })

  it('Ctrl+K, then G cycles the ghost before a run, and does nothing once typing has started', () => {
    const ready = setup({ chordPending: true, phase: 'ready' })
    ready.press(key('g'))
    expect(ready.actions.cycleGhost).toHaveBeenCalled()
    expect(ready.actions.type).not.toHaveBeenCalled()
    const running = setup({ chordPending: true, phase: 'running' })
    running.press(key('g'))
    expect(running.actions.cycleGhost).not.toHaveBeenCalled()
    expect(running.actions.type).not.toHaveBeenCalled()
    const elsewhere = setup({ chordPending: true, typing: false, phase: 'ready' })
    elsewhere.press(key('g'))
    expect(elsewhere.actions.cycleGhost).not.toHaveBeenCalled()
  })

  it('while the two-step shortcut waits, a modifier is part of the next key and any other key cancels', () => {
    const { actions, press } = setup({ chordPending: true })
    press(key('Control', { ctrlKey: true }))
    expect(actions.setChord).not.toHaveBeenCalled()
    expect(actions.type).not.toHaveBeenCalled()
    const e = press(key('x'))
    expect(e.preventDefault).toHaveBeenCalled()
    expect(actions.setChord).toHaveBeenCalledWith(false)
    expect(actions.type).not.toHaveBeenCalled()
  })

  it('from another view, a new snippet and the language picker go back to typing first', () => {
    const { actions, press } = setup({ typing: false })
    press(key('Enter', { ctrlKey: true }))
    expect(actions.toType).toHaveBeenCalledTimes(1)
    expect(actions.next).toHaveBeenCalled()
    press(key('L', { ctrlKey: true, shiftKey: true }))
    expect(actions.toType).toHaveBeenCalledTimes(2)
    press(key(',', { ctrlKey: true }))
    expect(actions.toType).toHaveBeenCalledTimes(2)
  })
})

describe('other views', () => {
  it("keys don't type outside the typing view", () => {
    const { actions, press } = setup({ typing: false })
    for (const k of ['a', 'Enter', 'Backspace', 'Tab']) expect(press(key(k)).preventDefault).not.toHaveBeenCalled()
    expect(actions.type).not.toHaveBeenCalled()
    expect(actions.back).not.toHaveBeenCalled()
  })
})
