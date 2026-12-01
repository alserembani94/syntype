import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { aidNames } from './lib/aids'
import { pickSnippet } from './languages/snippets'
import { CATALOG, languageInfo, loadedLanguage, loadLanguage } from './languages/catalog'
import type { Language, Snippet, SnippetLength } from './languages/types'
import { lengthInAddress, onSite, startLanguageId } from './lib/address'
import { useToast } from '@/components/composites/use-toast'
import { enterAccepts, useTypingTest, type TestOptions } from './hooks/useTypingTest'
import { isTouch, usePageFocus } from './hooks/usePageFocus'
import { MIN_ACCURACY_FOR_BEST, summarize } from './lib/stats'
import { atPending, caretPosition } from './lib/engine'
import { buildSuggestConfig } from './lib/suggest'
import { ENGINE_VERSION, engineOptions } from './lib/runcore'
import { load, save } from './lib/storage'
import { migrateBests, savedLength, type Bests } from './lib/settings'
import { openHistory } from './lib/history'
import { recordRun, snippetRules } from './lib/runlog'
import { useSubmission } from './hooks/useSubmission'
import type { Player } from './lib/account'
import { CHORD_TIMEOUT_MS, keyLabels, shortcut, shortcutText } from './lib/shortcuts'
import { CodeView } from './components/CodeView'
import { Header, type View } from './blocks/Header'
import { SettingsBar } from './blocks/SettingsBar'
import { useStableCallback } from './hooks/useStableCallback'
import { RenderMark } from './lib/renderMark'
import { AdSlot } from './components/AdSlot'
// Views that open on a click load on demand, so the game's first load carries only what typing needs.
// The overlays load on demand, keeping React Aria's collection and overlay code out of the
// first load; the pickers are fetched once the page is idle, so a shortcut opens them at once.
const loadLanguagePicker = () => import('./components/LanguagePicker')
const loadThemePicker = () => import('./components/ThemePicker')
const LanguagePicker = lazy(() => loadLanguagePicker().then((m) => ({ default: m.LanguagePicker })))
const ThemePicker = lazy(() => loadThemePicker().then((m) => ({ default: m.ThemePicker })))
const AboutDialog = lazy(() => import('./components/AboutDialog').then((m) => ({ default: m.AboutDialog })))
const RunsView = lazy(() => import('./components/RunsView').then((m) => ({ default: m.RunsView })))
// The status-bar cat: fetched once the page is idle when it's switched on.
const loadCat = () => import('./components/Cat')
const Cat = lazy(() => loadCat().then((m) => ({ default: m.Cat })))
import type { Cheer } from './components/Cat'
import { usualWpm } from './lib/usual'
import { applyCodeFont, savedCodeFont, savedCodeSize } from './lib/fonts'
const SettingsView = lazy(() => import('./components/SettingsView').then((m) => ({ default: m.SettingsView })))
const LeaderboardView = lazy(() => import('./components/LeaderboardView').then((m) => ({ default: m.LeaderboardView })))
import { applyTheme, getTheme, loadTheme, saveTheme } from './themes'
import { isLeaderboardPath, isRunsPath, isSettingsPath, languageFromPath, languagePage, leaderboardPage, RUNS_PAGE, SETTINGS_PAGE } from './seo/site'
import { Results } from './components/Results'
import { ownsKey } from './lib/keyTarget'
import { Kbd } from '@/components/ui/kbd'
import { cn } from '@/lib/utils'

/** An ad rail: hidden unless the window is wide and tall enough for both beside the column. */
const RAIL = 'fixed top-1/2 hidden -translate-y-1/2 transition-opacity duration-(--duration-slow) motion-reduce:transition-none min-[1360px]:grid [@media(max-height:680px)]:hidden!'

interface Settings {
  languageId: string
  length: SnippetLength
  autoIndent: boolean
  autoClose: boolean
  autocomplete: boolean
}

const bestKey = (s: Settings) =>
  `${s.languageId}:${s.length}${s.autoClose ? ':autoclose' : ''}${s.autocomplete ? ':autocomplete' : ''}`

const runOptions = (snippet: Snippet, s: Settings): TestOptions => {
  // The current language: loaded before the app starts, or before switching to it.
  const lang = loadedLanguage(s.languageId)
  return {
    // The engine as recordRun records it (ENGINE_VERSION), with the language's pairs and word characters.
    ...engineOptions(s, snippetRules(lang, snippet.code, s.autoClose), ENGINE_VERSION),
    suggest: s.autocomplete ? buildSuggestConfig(snippet.code, lang) : null,
  }
}


/** The view the address shows. */
const viewInAddress = (): View =>
  !onSite ? 'type' : isRunsPath(location.pathname) ? 'runs' : isLeaderboardPath(location.pathname) ? 'board' : isSettingsPath(location.pathname) ? 'settings' : 'type'
const BOARD_PAGE = leaderboardPage(CATALOG)
const pageTitle = (v: View, languageId: string) =>
  v === 'runs' ? RUNS_PAGE.title : v === 'board' ? BOARD_PAGE.title : v === 'settings' ? SETTINGS_PAGE.title : languagePage(languageInfo(languageId)).title

function showLanguageInAddress(id: string) {
  if (!onSite || isRunsPath(location.pathname) || isLeaderboardPath(location.pathname)) return
  const page = languagePage(languageInfo(id))
  document.title = page.title
  try {
    if (location.pathname !== page.path) history.replaceState(null, '', page.path + location.search + location.hash)
  } catch {
    /* some embedded pages can't change their address */
  }
}

const NAV_KEYS: Record<string, 'right' | 'end' | 'down'> = { ArrowRight: 'right', End: 'end', ArrowDown: 'down' }

export default function App() {
  // main.tsx has loaded it (a language page wins over the language saved from last time).
  const toast = useToast()
  const [languageId, setLanguageId] = useState(startLanguageId)
  const language = loadedLanguage(languageId)
  const [length, setLength] = useState<SnippetLength>(() => savedLength(lengthInAddress ?? load('length', 'medium')))
  const [view, setView] = useState<View>(viewInAddress)
  // A caret that glides between letters (on by default; switched in Settings).
  const [smoothCaret, setSmoothCaret] = useState(() => load('smoothCaret', true))
  const changeSmoothCaret = (on: boolean) => {
    setSmoothCaret(on)
    save('smoothCaret', on)
  }
  // The code font and size (src/lib/fonts.ts; chosen in Settings). index.html's boot script applied
  // the saved ones before the first paint; this keeps them applied and saved.
  const [codeFontId, setCodeFontId] = useState(savedCodeFont)
  const [codeSize, setCodeSize] = useState(savedCodeSize)
  useEffect(() => applyCodeFont(codeFontId, codeSize), [codeFontId, codeSize])
  // The status-bar cat (on by default; switched in Settings).
  const [cat, setCat] = useState(() => load('cat', true))
  const changeCat = (on: boolean) => {
    setCat(on)
    save('cat', on)
  }
  const [autoIndent, setAutoIndent] = useState(() => load('autoIndent', true))
  const [autoClose, setAutoClose] = useState(() => load('autoClose', true))
  // Saved as "intellisense" before the feature was renamed; carried over once.
  const [autocomplete, setAutocomplete] = useState(() => load('autocomplete', load('intellisense', true)))
  const settings: Settings = { languageId, length, autoIndent, autoClose, autocomplete }
  const [bests, setBests] = useState<Bests>(() => migrateBests(load('bests', {})))
  const [firstSnippet] = useState(() => pickSnippet(language.snippets, length))
  const {
    state,
    elapsed,
    load: loadSnippet,
    type,
    back,
    move,
    suggestNav,
    accept,
    dismiss,
    pause,
    resume,
  } = useTypingTest(firstSnippet, runOptions(firstSnippet, settings))
  const [bestAtStart, setBestAtStart] = useState(() => bests[bestKey(settings)] ?? 0)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const { run, phase, snippet } = state
  const currentKey = bestKey(settings)

  const result = useMemo(
    () => (phase === 'done' ? summarize(run, elapsed, state.samples, state.pausedMs / 1000) : null),
    [phase, run, elapsed, state.samples, state.pausedMs],
  )
  const isBest = !!result && result.wpm > bestAtStart && result.accuracy >= MIN_ACCURACY_FOR_BEST
  // Bests including the run that just finished.
  const currentBests = useMemo<Bests>(
    () => (isBest && result ? { ...bests, [currentKey]: result.wpm } : bests),
    [isBest, result, bests, currentKey],
  )

  useEffect(() => {
    if (isBest) save('bests', currentBests)
  }, [isBest, currentBests])

  // Every finished run goes into local history with its keystroke log
  // (src/lib/history.ts), once. Where the browser won't store it, nothing happens.
  const [runHistory] = useState(() => openHistory())
  // The signed-in player (from the header's Account), whose runs go to the leaderboard.
  const [player, setPlayer] = useState<{ player: Player | null; siteKey: string | null }>({ player: null, siteKey: null })
  const onPlayer = useCallback((p: Player | null, siteKey: string | null) => setPlayer({ player: p, siteKey }), [])
  const submission = useSubmission(player.player, player.siteKey, state, runHistory)
  const submitRun = submission.submit
  // How the status-bar cat greets the results: a dash when this run beats the player's usual
  // speed (from local history, read before this run is added), sparkles for a personal best.
  const [cheer, setCheer] = useState<{ run: number; kind: Cheer } | null>(null)
  const cheeredRun = useRef(-1)
  useEffect(() => {
    if (phase !== 'done' || !result || !cat || cheeredRun.current === state.runId) return
    cheeredRun.current = state.runId
    const run = state.runId
    const like = { language: languageId, length, aids: { autoIndent, autoClose, autocomplete }, before: Date.now() }
    const best = isBest
    const wpm = result.wpm
    runHistory
      .then((h) => h?.runs({ language: languageId }) ?? [])
      .catch(() => [])
      .then((runs) => {
        const usual = usualWpm(runs, like)
        const fast = usual !== null && wpm > usual
        setCheer({ run, kind: fast ? (best ? 'fastBest' : 'fast') : best ? 'best' : 'done' })
      })
  }, [phase, result, cat, state.runId, languageId, length, autoIndent, autoClose, autocomplete, isBest, runHistory])
  const recordedRun = useRef(-1)
  useEffect(() => {
    if (phase !== 'done' || recordedRun.current === state.runId) return
    recordedRun.current = state.runId
    const aids = { autoIndent, autoClose, autocomplete }
    const runId = state.runId
    recordRun(language, state, aids)
      .then(async (record) => {
        await (await runHistory)?.add(record)
        submitRun(runId, record)
      })
      .catch((err) => console.warn('This run could not be saved to local history:', err))
  }, [phase, state, language, autoIndent, autoClose, autocomplete, runHistory, submitRun])

  const start = useCallback(
    (s: Snippet, changes: Partial<Settings> = {}) => {
      const upcoming: Settings = { languageId, length, autoIndent, autoClose, autocomplete, ...changes }
      setBests(currentBests)
      setBestAtStart(currentBests[bestKey(upcoming)] ?? 0)
      loadSnippet(s, runOptions(s, upcoming))
      inputRef.current?.focus({ preventScroll: true })
    },
    [languageId, length, autoIndent, autoClose, autocomplete, currentBests, loadSnippet, setBests],
  )
  const next = useCallback(
    () => start(pickSnippet(language.snippets, length, snippet.name)),
    [start, language, length, snippet.name],
  )
  const retry = useCallback(() => start(snippet), [start, snippet])

  // Ctrl/⌘+K was pressed: the next key completes the two-step shortcut (or cancels it).
  // The ref is what the key handler reads; the state shows the hint.
  const [chord, setChordShown] = useState(false)
  const chordRef = useRef(false)
  const chordTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const setChord = useCallback((on: boolean) => {
    chordRef.current = on
    setChordShown(on)
    clearTimeout(chordTimer.current)
    if (on)
      chordTimer.current = setTimeout(() => {
        chordRef.current = false
        setChordShown(false)
      }, CHORD_TIMEOUT_MS)
  }, [])
  useEffect(() => () => clearTimeout(chordTimer.current), [])

  // Keyboard: the whole page listens, so typing works without clicking first.
  const suggestOpen = !!state.suggest
  const enterAcceptsNow = enterAccepts(state)
  const keyState = { view, toType: () => showView('type'), openLanguage: () => setPickerOpen(true), openTheme: () => setThemeOpen(true), openSettings: () => showView('settings'), setChord, phase, autoIndent, indentSize: language.indentSize ?? 2, indentWithTabs: !!language.indentWithTabs, suggestOpen, enterAccepts: enterAcceptsNow, next, retry, type, back, move, suggestNav, accept, dismiss }
  const latest = useRef(keyState)
  useLayoutEffect(() => {
    latest.current = keyState
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = latest.current
      // The pickers handle their own keys.
      if (e.target instanceof Element && e.target.closest('[role="dialog"]')) return

      // Shortcuts (src/lib/shortcuts.ts) work everywhere outside the pickers.
      const command = shortcut(e, chordRef.current)
      if (command) {
        e.preventDefault()
        if (command === 'chordStart') return s.setChord(true)
        s.setChord(false)
        // From My runs, typing shortcuts go back to typing first.
        if ((command === 'newSnippet' || command === 'language') && s.view !== 'type') s.toType()
        if (command === 'newSnippet') s.next()
        else if (command === 'language') s.openLanguage()
        else if (command === 'theme') s.openTheme()
        else if (command === 'settings') s.openSettings()
        // 'chordCancel': the key that cancelled is swallowed, as VS Code does.
        return
      }
      if (chordRef.current) return // a modifier, pressed on the way to the second key
      // My runs has its own controls; keys don't type there.
      if (s.view !== 'type') return

      // A focused control that uses this key (a button's Enter, a toggle group's arrows) keeps it.
      if (ownsKey(e)) return

      if (s.phase === 'done') {
        if (e.key === 'Enter') {
          e.preventDefault()
          s.next()
        } else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) {
          e.preventDefault()
          s.retry()
        }
        return
      }

      // While the suggestion list is open it gets the keys VS Code gives it.
      if (s.suggestOpen && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const handled: Record<string, () => void> = {
          ArrowDown: () => s.suggestNav(1),
          ArrowUp: () => s.suggestNav(-1),
          Tab: () => s.accept(),
          Escape: () => s.dismiss(),
        }
        // VS Code's "smart" Enter: it accepts only when that changes the text; otherwise it
        // falls through to a new line below, which closes the list (enterAccepts, typing.ts).
        if (s.enterAccepts) handled.Enter = () => s.accept()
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
        s.back(e.ctrlKey || e.altKey || e.metaKey)
      } else if ((e.ctrlKey && !e.altKey) || e.metaKey) {
        return // leave browser shortcuts alone
      } else if (NAV_KEYS[e.key] && !e.shiftKey && !e.altKey) {
        e.preventDefault()
        s.move(NAV_KEYS[e.key])
      } else if (e.key === 'Enter') {
        e.preventDefault()
        s.type('\n')
      } else if (e.key === 'Tab') {
        e.preventDefault()
        if (!s.autoIndent) {
          if (s.indentWithTabs) s.type('\t')
          else for (let i = 0; i < s.indentSize; i++) s.type(' ')
        }
      } else if (e.key.length === 1) {
        e.preventDefault()
        s.type(e.key)
      } else return
      inputRef.current?.focus({ preventScroll: true })
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => inputRef.current?.focus({ preventScroll: true }), [])

  // The clock only counts while keys can reach the game; time away isn't typing time.
  const focused = usePageFocus()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [themeOpen, setThemeOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  useEffect(() => {
    // The clock also stops while a picker, the about dialog or My runs is open.
    if (focused && !pickerOpen && !themeOpen && !aboutOpen && !accountOpen && view === 'type') resume()
    else pause()
  }, [focused, pickerOpen, themeOpen, aboutOpen, accountOpen, view, pause, resume])

  // Switching between typing and My runs; on the site it's a real address, so Back works.
  const showView = (v: View) => {
    if (v === view) return
    setView(v)
    if (onSite) {
      const page = v === 'runs' ? RUNS_PAGE : v === 'board' ? BOARD_PAGE : v === 'settings' ? SETTINGS_PAGE : languagePage(language)
      history.pushState(null, '', page.path)
      document.title = page.title
    }
    if (v === 'type') requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }))
  }
  useEffect(() => {
    if (!onSite) return
    const onPop = () => {
      const v = viewInAddress()
      setView(v)
      document.title = pageTitle(v, languageId)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [languageId])
  useEffect(() => {
    if (view !== 'type' && onSite) document.title = pageTitle(view, languageId)
  }, [view, languageId])

  // The site's pages carry an about section in their HTML, for search engines
  // and link previews. Once the app runs, it opens as a dialog from the footer
  // instead of sitting below the editor. (The single-file artifact has none.)
  const [aboutSection] = useState(() => (typeof document !== 'undefined' ? document.getElementById('about') : null))
  useEffect(() => {
    document.documentElement.classList.add('app-ready')
    // Fetch the pickers once the page is idle (see loadLanguagePicker).
    const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 2000))
    idle(() => {
      void loadLanguagePicker()
      void loadThemePicker()
      // The cat only when it's switched on; switching it on later fetches it then.
      if (load('cat', true)) void loadCat()
    })
  }, [])
  const closeAbout = () => {
    setAboutOpen(false)
    inputRef.current?.focus({ preventScroll: true })
  }
  /** A language link in the about dialog: switch here instead of loading the page again. */
  const aboutLanguage = (path: string) => {
    const id = languageFromPath(path, CATALOG)
    if (!id) return false
    closeAbout()
    if (id !== languageId) changeLanguage(id)
    return true
  }
  const overlay = phase === 'done' || focused ? null : phase === 'running' ? 'paused' : 'start'

  // Language service status, shown in the status bar like VS Code's.
  const service = state.suggestConfig?.service ?? null
  const serviceStatus = useSyncExternalStore(
    useCallback((cb: () => void) => (service ? service.onStatus(cb) : () => {}), [service]),
    () => service?.status() ?? null,
  )
  // A service that waits to be asked (TypeScript's 4 MB compiler) starts on the player's first
  // key or tap: the page focuses the editor itself, so focus alone says nothing about intent.
  useEffect(() => {
    if (!service?.start || service.status() !== 'idle') return
    const go = () => service.start?.()
    window.addEventListener('keydown', go, { once: true, capture: true })
    window.addEventListener('pointerdown', go, { once: true, capture: true })
    return () => {
      window.removeEventListener('keydown', go, { capture: true })
      window.removeEventListener('pointerdown', go, { capture: true })
    }
  }, [service])
  const serviceLabel =
    serviceStatus === 'starting'
      ? `${language.name} autocomplete starting…`
      : serviceStatus === 'failed'
        ? `${language.name} autocomplete unavailable, using basic suggestions`
        : serviceStatus === 'ready'
          ? `${language.name} autocomplete`
          : null

  // Stable, so the memoised CodeView skips renders where nothing it shows changed.
  const onMobileInput = useCallback(
    (text: string, deleted: boolean) => {
      if (deleted) back(false)
      for (const ch of text) type(ch)
    },
    [back, type],
  )

  // The theme: index.html shows the saved one before the first paint; the picker previews others.
  const [themeId, setThemeId] = useState(loadTheme)
  useEffect(() => applyTheme(themeId), [themeId])
  const closeTheme = () => {
    applyTheme(themeId)
    setThemeOpen(false)
    inputRef.current?.focus({ preventScroll: true })
  }
  /** From Settings: applies and saves at once (no dialog to close). */
  const chooseTheme = (id: string) => {
    setThemeId(id)
    saveTheme(id)
    applyTheme(id)
  }
  /** "More settings…" in the theme dialog. */
  const themeToSettings = () => {
    applyTheme(themeId)
    setThemeOpen(false)
    showView('settings')
  }
  const pickTheme = (id: string) => {
    setThemeId(id)
    saveTheme(id)
    applyTheme(id)
    setThemeOpen(false)
    inputRef.current?.focus({ preventScroll: true })
  }

  const closePicker = () => {
    setPickerOpen(false)
    inputRef.current?.focus({ preventScroll: true })
  }
  // Switching language waits for its file (instant once the picker has fetched them all);
  // if switches overlap, the last one wins.
  const switching = useRef(0)
  const whenLoaded = (id: string, then: (lang: Language) => void) => {
    const turn = ++switching.current
    loadLanguage(id).then(
      (lang) => turn === switching.current && then(lang),
      () => turn === switching.current && toast.show(`${languageInfo(id).name} couldn’t be loaded. Check your connection and try again.`, { tone: 'error' }),
    )
  }
  /** From My runs: type exactly this snippet, switching language and length to match it. */
  const typeSnippet = (id: string, name: string) => whenLoaded(id, (lang) => {
    const target = lang.snippets.find((x) => x.name === name)
    if (!target) return
    setLanguageId(lang.id)
    save('language', lang.id)
    setLength(target.length)
    save('length', target.length)
    start(target, { languageId: lang.id, length: target.length })
    setView('type')
    if (onSite) {
      const page = languagePage(lang)
      history.pushState(null, '', page.path)
      document.title = page.title
    }
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }))
  })
  const pickLanguage = (id: string) => {
    closePicker()
    if (id !== languageId) changeLanguage(id)
  }
  const changeLanguage = (id: string) =>
    whenLoaded(id, (lang) => {
      setLanguageId(lang.id)
      save('language', lang.id)
      showLanguageInAddress(lang.id)
      start(pickSnippet(lang.snippets, length), { languageId: lang.id })
    })
  /**
   * start() puts focus in the editor, so a click on a setting leaves you ready to type.
   * A setting changed from the keyboard (its control focus-visible) keeps focus instead,
   * so the settings row can be used with the arrow keys.
   */
  const keepingKeyboardFocus = (change: () => void) => {
    const el = document.activeElement
    const keep = el instanceof HTMLElement && el.matches(':focus-visible') && el.closest('[data-settings]') ? el : null
    change()
    keep?.focus({ preventScroll: true })
  }
  const changeLength = (l: SnippetLength) =>
    keepingKeyboardFocus(() => {
      setLength(l)
      save('length', l)
      start(pickSnippet(language.snippets, l), { length: l })
    })
  const toggleIndent = () =>
    keepingKeyboardFocus(() => {
      const v = !autoIndent
      setAutoIndent(v)
      save('autoIndent', v)
      start(snippet, { autoIndent: v })
    })
  const toggleClose = () =>
    keepingKeyboardFocus(() => {
      const v = !autoClose
      setAutoClose(v)
      save('autoClose', v)
      start(snippet, { autoClose: v })
    })
  const toggleAutocomplete = () =>
    keepingKeyboardFocus(() => {
      const v = !autocomplete
      setAutocomplete(v)
      save('autocomplete', v)
      start(snippet, { autocomplete: v })
    })

  // Fixed identities for the memoised Header and SettingsBar, so typing never redraws them.
  const onView = useStableCallback(showView)
  const openAbout = useStableCallback(() => setAboutOpen(true))
  const openTheme = useStableCallback(() => setThemeOpen(true))
  const openLanguage = useStableCallback(() => setPickerOpen(true))
  const onLength = useStableCallback(changeLength)
  const onToggleIndent = useStableCallback(toggleIndent)
  const onToggleClose = useStableCallback(toggleClose)
  const onToggleAutocomplete = useStableCallback(toggleAutocomplete)
  const onNewSnippet = useStableCallback(() => {
    next()
    inputRef.current?.focus({ preventScroll: true })
  })

  const keys = keyLabels()
  const { line, col } = caretPosition(run)
  // The status bar's counters keep the width of their largest value for this snippet, so they
  // (and the cat beside them) never shift as digits are added. The bar's font is monospaced.
  const counterWidths = useMemo(() => {
    const lines = snippet.code.split('\n')
    const widest = Math.max(...lines.map((l) => l.length)) + 1
    const n = [...snippet.code].length
    return { caret: `Ln ${lines.length}, Col ${widest}`.length, chars: `${n} / ${n} chars`.length }
  }, [snippet.code])
  const best = currentBests[currentKey]

  return (
    <div className="mx-auto grid max-w-230 gap-4.5" style={{ '--tab-size': language.indentSize ?? 2 } as React.CSSProperties}>
      {/* Side ads on wide screens; they fade back while a snippet is being typed. */}
      {/* Rails sit in the margins either side of the 920px column, only where both fit; they fade back while typing. */}
      <AdSlot slot="rail" className={cn(RAIL, 'right-[calc(50%+500px)]', phase === 'running' && 'opacity-35')} />
      <AdSlot slot="rail" className={cn(RAIL, 'left-[calc(50%+500px)]', phase === 'running' && 'opacity-35')} />
      {pickerOpen && (
        <Suspense fallback={null}>
          <LanguagePicker languages={CATALOG} currentId={languageId} onSelect={pickLanguage} onClose={closePicker} />
        </Suspense>
      )}
      {aboutOpen && aboutSection && (
        <Suspense fallback={null}>
          <AboutDialog section={aboutSection} onLanguage={aboutLanguage} onClose={closeAbout} />
        </Suspense>
      )}
      {themeOpen && (
        <Suspense fallback={null}>
          <ThemePicker
            currentId={themeId}
            onPreview={applyTheme}
            onSelect={pickTheme}
            onClose={closeTheme}
            onSettings={themeToSettings}
          />
        </Suspense>
      )}
      <Header
        view={view}
        onSite={onSite}
        onView={onView}
        onAccountOpenChange={setAccountOpen}
        onPlayer={onPlayer}
        history={runHistory}
        hasAbout={!!aboutSection}
        onAbout={openAbout}
        themeName={getTheme(themeId).name}
        themeShortcut={shortcutText('theme')}
        onTheme={openTheme}
        settingsShortcut={shortcutText('settings')}
      />

      {view === 'board' ? (
        <Suspense fallback={<section className="grid gap-4" aria-busy="true" aria-label="Loading" />}>
          <LeaderboardView languages={CATALOG} language={languageId} length={length} onLanguage={changeLanguage} onLength={changeLength} player={player.player} onType={typeSnippet} />
        </Suspense>
      ) : view === 'runs' ? (
        <Suspense fallback={<section className="grid gap-4" aria-busy="true" aria-label="Loading" />}>
          <RunsView languages={CATALOG} history={runHistory} language={languageId} length={length} onLanguage={changeLanguage} onLength={changeLength} inAddress={onSite} onType={typeSnippet} onSettings={() => showView('settings')} />
        </Suspense>
      ) : view === 'settings' ? (
        <Suspense fallback={<section className="grid gap-4" aria-busy="true" aria-label="Loading" />}>
          <SettingsView
            sample={{ name: snippet.name, code: snippet.code, language: language.name, highlight: language.highlight }}
            themeId={themeId}
            onTheme={chooseTheme}
            codeFont={codeFontId}
            onCodeFont={setCodeFontId}
            codeSize={codeSize}
            onCodeSize={setCodeSize}
            smoothCaret={smoothCaret}
            onSmoothCaret={changeSmoothCaret}
            cat={cat}
            onCat={changeCat}
            history={runHistory}
          />
        </Suspense>
      ) : (
        <>
          <SettingsBar
            languageName={language.name}
            languageShortcut={shortcutText('language')}
            onLanguage={openLanguage}
            length={length}
            autoIndent={autoIndent}
            autoClose={autoClose}
            autocomplete={autocomplete}
            onLength={onLength}
            onToggleIndent={onToggleIndent}
            onToggleClose={onToggleClose}
            onToggleAutocomplete={onToggleAutocomplete}
            newSnippetShortcut={shortcutText('newSnippet')}
            onNewSnippet={onNewSnippet}
          />

          <RenderMark id="editor">
            <section className="pane">
              <div className="tabbar">
                <div className="tab">
                  <span className="dot" />
                  <span>{snippet.name}</span>
                </div>
                <span className="lang">{language.name}</span>
              </div>

              {result ? (
                <Results
                  key={state.runId}
                  result={result}
                  isBest={isBest}
                  info={{
                    language: language.name,
                    languageId: language.id,
                    length,
                    snippet: snippet.name,
                    assists: aidNames({ autoIndent, autoClose, autocomplete }),
                  }}
                  run={run}
                  highlight={language.highlight}
                  onNext={next}
                  onRetry={retry}
                  leaderboard={submission.view}
                  onResubmit={submission.retry}
                />
              ) : (
                <CodeView
                  code={snippet.code}
                  highlight={language.highlight}
                  run={run}
                  typing={phase === 'running'}
                  inputRef={inputRef}
                  onMobileInput={onMobileInput}
                  suggest={state.suggest}
                  onAccept={accept}
                  smoothCaret={smoothCaret}
                  overlay={overlay}
                  touch={isTouch()}
                />
              )}

              <div className="statusbar">
                <span style={{ minWidth: `${counterWidths.caret}ch` }}>
                  Ln {line}, Col {col}
                </span>
                <span style={{ minWidth: `${counterWidths.chars}ch` }}>
                  {run.pos} / {run.chars.length} chars
                </span>
                {cat && (
                  <Suspense fallback={<span className="cat-lane" />}>
                    <Cat phase={phase} paused={overlay === 'paused'} cheer={phase === 'done' && cheer?.run === state.runId ? cheer.kind : null} />
                  </Suspense>
                )}
                {/* Personal best is a score too, so it waits for the results screen. */}
                <span className="push">
                  {phase === 'done' &&
                    `best (${[language.name, length, autoClose && 'auto-close', autocomplete && 'autocomplete'].filter(Boolean).join(', ')}): ${best ? `${Math.round(best)} wpm` : '—'}`}
                </span>
                {serviceLabel && (
                  <span
                    className={`service ${serviceStatus}`}
                    title={
                      serviceStatus === 'failed'
                        ? `Couldn't start: ${service?.failure?.() ?? 'unknown reason'}`
                        : "Type-aware suggestions from the language's own service"
                    }
                  >
                    {serviceLabel}
                  </span>
                )}
                <span>{language.indentWithTabs ? 'Tab Size' : 'Spaces'}: {language.indentSize ?? 2}</span>
                <span>UTF-8</span>
              </div>
            </section>
          </RenderMark>

          <p
            className={cn('-mt-1.5 mb-0 flex flex-wrap items-center gap-1 text-sm max-sm:hidden', chord || atPending(run) || suggestOpen ? 'text-primary' : 'text-muted-foreground')}
            style={{ visibility: phase === 'done' && !chord ? 'hidden' : undefined }}
          >
            {chord ? (
              <>
                <Kbd>{keys.mod}</Kbd>+
                <Kbd>K</Kbd> pressed · <Kbd>T</Kbd> theme · any other key cancels
              </>
            ) : suggestOpen ? (
              <>
                {enterAcceptsNow ? (
                  <>
                    <Kbd>tab</Kbd> <Kbd>enter</Kbd> accept
                  </>
                ) : (
                  <>
                    <Kbd>tab</Kbd> accept · <Kbd>enter</Kbd> new line
                  </>
                )}{' '}
                · <Kbd>↑</Kbd> <Kbd>↓</Kbd> choose · <Kbd>esc</Kbd> close
              </>
            ) : !atPending(run) ? (
              phase === 'ready' ? (
                <>
                  start typing when you're ready · <Kbd>{keys.mod}</Kbd>+
                  <Kbd>enter</Kbd> new snippet · <Kbd>{keys.mod}</Kbd>+
                  <Kbd>{keys.shift}</Kbd>+
                  <Kbd>L</Kbd> language · <Kbd>{keys.mod}</Kbd>+<Kbd>⌫</Kbd> deletes a word
                </>
              ) : (
                <>
                  <Kbd>{keys.mod}</Kbd>+
                  <Kbd>enter</Kbd> new snippet · <Kbd>{keys.mod}</Kbd>+<Kbd>⌫</Kbd> deletes a word · results appear when you finish
                </>
              )
            ) : run.chars[run.pos] === '\n' ? (
              <>
                auto-closed below · <Kbd>↓</Kbd> to move past it
              </>
            ) : (
              <>
                auto-closed · type it, or <Kbd>→</Kbd> <Kbd>end</Kbd> to move past
              </>
            )}
          </p>
        </>
      )}
    </div>
  )
}
