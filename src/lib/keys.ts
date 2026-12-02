/**
 * The page's keyboard handler: the whole page listens, so typing works
 * without clicking first. A pure function of the key, what the app shows and
 * what it can do, so it's tested without a browser (keys.test.ts). App calls
 * it from one listener that reads the latest state from a ref, so a keystroke
 * never re-adds a listener or re-renders anything but the editor.
 */
import type { Move } from './engine'
import { ownsKey } from './keyTarget'
import { shortcut, type KeyLike } from './shortcuts'
import type { TestState } from './typing'

export interface KeyEventLike extends KeyLike {
  target: EventTarget | null
  preventDefault(): void
}

/** What the app shows when a key arrives. */
export interface KeyState {
  /** The typing view is showing (not My runs, the leaderboard or Settings). */
  typing: boolean
  phase: TestState['phase']
  /** Ctrl/⌘+K was just pressed: this key completes (or cancels) the two-step shortcut. */
  chordPending: boolean
  suggestOpen: boolean
  /** Enter would accept the selected suggestion (VS Code's "smart" Enter, typing.ts). */
  enterAccepts: boolean
  autoIndent: boolean
  indentSize: number
  indentWithTabs: boolean
}

export interface KeyActions {
  setChord(on: boolean): void
  /** Back to the typing view, from another view. */
  toType(): void
  openLanguage(): void
  openTheme(): void
  openSettings(): void
  /** The next ghost to race: off, your best, the leader (Ctrl/⌘+K, then G). */
  cycleGhost(): void
  next(): void
  retry(): void
  type(ch: string): void
  back(word: boolean): void
  move(dir: Move): void
  suggestNav(delta: number): void
  accept(): void
  dismiss(): void
  /** Puts focus back in the editor's input after a key it typed. */
  focusInput(): void
}

const NAV_KEYS: Record<string, Move> = { ArrowRight: 'right', End: 'end', ArrowDown: 'down' }

/** The element a key went to, where there's a DOM to have one. */
const elementOf = (target: EventTarget | null) => (typeof Element !== 'undefined' && target instanceof Element ? target : null)

export function handleKey(e: KeyEventLike, s: KeyState, a: KeyActions): void {
  const el = elementOf(e.target)
  // The pickers handle their own keys.
  if (el?.closest('[role="dialog"]')) return

  // Shortcuts (src/lib/shortcuts.ts) work everywhere outside the pickers.
  const command = shortcut(e, s.chordPending)
  if (command) {
    e.preventDefault()
    if (command === 'chordStart') return a.setChord(true)
    a.setChord(false)
    // From My runs, typing shortcuts go back to typing first.
    if ((command === 'newSnippet' || command === 'language') && !s.typing) a.toType()
    if (command === 'newSnippet') a.next()
    else if (command === 'language') a.openLanguage()
    else if (command === 'theme') a.openTheme()
    else if (command === 'settings') a.openSettings()
    // The ghost is chosen before a run: once typing has started, the race is set.
    else if (command === 'ghost' && s.typing && s.phase === 'ready') a.cycleGhost()
    // 'chordCancel': the key that cancelled is swallowed, as VS Code does.
    return
  }
  if (s.chordPending) return // a modifier, pressed on the way to the second key
  // My runs has its own controls; keys don't type there.
  if (!s.typing) return

  // A focused control that uses this key (a button's Enter, a toggle group's arrows) keeps it.
  if (el && ownsKey({ key: e.key, target: el })) return

  if (s.phase === 'done') {
    if (e.key === 'Enter') {
      e.preventDefault()
      a.next()
    } else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      a.retry()
    }
    return
  }

  // While the suggestion list is open it gets the keys VS Code gives it.
  if (s.suggestOpen && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const handled: Record<string, () => void> = {
      ArrowDown: () => a.suggestNav(1),
      ArrowUp: () => a.suggestNav(-1),
      Tab: () => a.accept(),
      Escape: () => a.dismiss(),
    }
    // VS Code's "smart" Enter: it accepts only when that changes the text; otherwise it
    // falls through to a new line below, which closes the list (enterAccepts, typing.ts).
    if (s.enterAccepts) handled.Enter = () => a.accept()
    if (handled[e.key]) {
      e.preventDefault()
      handled[e.key]()
      return
    }
  }

  // Esc only closes things; with nothing open it does nothing, so it can't cost a run.
  if (e.key === 'Escape') return
  if (e.key === 'Backspace') {
    e.preventDefault()
    a.back(e.ctrlKey || e.altKey || e.metaKey)
  } else if ((e.ctrlKey && !e.altKey) || e.metaKey) {
    return // leave browser shortcuts alone
  } else if (NAV_KEYS[e.key] && !e.shiftKey && !e.altKey) {
    e.preventDefault()
    a.move(NAV_KEYS[e.key])
  } else if (e.key === 'Enter') {
    e.preventDefault()
    a.type('\n')
  } else if (e.key === 'Tab') {
    e.preventDefault()
    if (!s.autoIndent) {
      if (s.indentWithTabs) a.type('\t')
      else for (let i = 0; i < s.indentSize; i++) a.type(' ')
    }
  } else if (e.key.length === 1) {
    e.preventDefault()
    a.type(e.key)
  } else return
  a.focusInput()
}
