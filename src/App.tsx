import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { aidNames, aidsOf } from './lib/aids'
import { pickSnippet } from './languages/snippets'
import { CATALOG, languageInfo, loadedLanguage, loadLanguage } from './languages/catalog'
import { settingsOf, type Language, type Snippet, type SnippetLength } from './languages/types'
import { addressPlace, lengthInAddress, onSite, startLanguageId, startView } from './lib/address'
import { navigate } from './lib/navigate'
import { useToast } from '@/components/composites/use-toast'
import { enterAccepts, useTypingTest, type TestOptions } from './hooks/useTypingTest'
import { isTouch, usePageFocus } from './hooks/usePageFocus'
import { summarize } from './lib/stats'
import { atPending, caretPosition } from './lib/engine'
import { buildSuggestConfig } from './lib/suggest'
import { readSetting, useSetting, writeSetting } from './lib/settings'
import { openHistory } from './lib/history'
import { ENGINE_VERSION, engineOptions, type TypingAids } from './lib/runcore'
import { snippetRules } from './lib/runlog'
import { useSubmission } from './hooks/useSubmission'
import { useRunOutcome } from './hooks/useRunOutcome'
import type { Player } from './lib/account'
import { CHORD_TIMEOUT_MS, keyLabels, shortcutText } from './lib/shortcuts'
import { handleKey, type KeyActions, type KeyState } from './lib/keys'
import { CodeView } from './components/CodeView'
import { Header } from './blocks/Header'
import { SettingsBar } from './blocks/SettingsBar'
import { ROUTES, type View } from './routes'
import { useStableCallback } from './hooks/useStableCallback'
import { RenderMark } from './lib/renderMark'
import { AdSlot } from './components/AdSlot'
import { ServiceStatus } from './components/ServiceStatus'
// The overlays load on demand, keeping React Aria's collection and overlay code out of the
// first load; the pickers are fetched once the page is idle, so a shortcut opens them at once.
// The views behind the header load on demand too (src/routes.ts).
const loadLanguagePicker = () => import('./components/LanguagePicker')
const loadThemePicker = () => import('./components/ThemePicker')
const LanguagePicker = lazy(() => loadLanguagePicker().then((m) => ({ default: m.LanguagePicker })))
const ThemePicker = lazy(() => loadThemePicker().then((m) => ({ default: m.ThemePicker })))
const AboutDialog = lazy(() => import('./components/AboutDialog').then((m) => ({ default: m.AboutDialog })))
// The status-bar cat: fetched once the page is idle when it's switched on.
const loadCat = () => import('./components/Cat')
const Cat = lazy(() => loadCat().then((m) => ({ default: m.Cat })))
import { applyCodeFont, knownCodeFont } from './lib/fonts'
import { applyTheme, getTheme, loadTheme, saveTheme } from './themes'
import { languageFromPath } from './seo/site'
import { Results } from './components/Results'
import { GhostStatus } from './components/GhostStatus'
import { useGhost } from './hooks/useGhost'
import { raceResult, type PlayerClock } from './lib/ghost'
import { nextGhost, type GhostChoice } from './lib/ghostChoice'
import type { GhostWanted } from './lib/ghostSource'
import type { RacedGhost, RunRecord } from './lib/runlog'
// The ghost in the editor: fetched only when a ghost is raced.
const GhostLayer = lazy(() => import('./components/GhostLayer').then((m) => ({ default: m.GhostLayer })))
import { Kbd } from '@/components/ui/kbd'
import { cn } from '@/lib/utils'

/** An ad rail: hidden unless the window is wide and tall enough for both beside the column. */
const RAIL =
  'fixed top-1/2 hidden -translate-y-1/2 transition-opacity duration-(--duration-slow) motion-reduce:transition-none min-[1360px]:grid [@media(max-height:680px)]:hidden!'

/** What a view behind the header shows while its code loads. */
const LOADING = <section className="grid gap-4" aria-busy="true" aria-label="Loading" />

/** The one overlay open over the app, if any: the pickers, About, or the account dialogs and menu. */
type Overlay = 'language' | 'theme' | 'about' | 'account' | null

const runOptions = (snippet: Snippet, languageId: string, aids: TypingAids): TestOptions => {
  // The current language: loaded before the app starts, or before switching to it.
  const lang = loadedLanguage(languageId)
  return {
    // The engine as recordRun records it (ENGINE_VERSION), with the language's pairs and word characters.
    ...engineOptions(aids, snippetRules(lang, snippet.code, aids.autoClose), ENGINE_VERSION),
    suggest: aids.autocomplete ? buildSuggestConfig(snippet.code, lang) : null,
  }
}

const savedAids = (): TypingAids => ({ autoIndent: readSetting('autoIndent'), autoClose: readSetting('autoClose'), autocomplete: readSetting('autocomplete') })

export default function App() {
  // main.tsx has loaded it (a language page wins over the language saved from last time).
  const toast = useToast()
  const [languageId, setLanguageId] = useState(startLanguageId)
  const language = loadedLanguage(languageId)
  const { indentSize } = settingsOf(language)
  const [length, setLength] = useState<SnippetLength>(() => lengthInAddress ?? readSetting('length'))
  const [view, setView] = useState<View>(startView)
  // The one overlay open, if any.
  const [overlay, setOverlay] = useState<Overlay>(null)
  // A caret that glides between letters (on by default; switched in Settings).
  const [smoothCaret, setSmoothCaret] = useSetting('smoothCaret')
  // The code font and size (src/lib/fonts.ts; chosen in Settings). index.html's boot script applied
  // the saved ones before the first paint; this keeps them applied and saved.
  const [savedCodeFont, setCodeFont] = useSetting('codeFont')
  const codeFont = knownCodeFont(savedCodeFont)
  const [codeSize, setCodeSize] = useSetting('codeSize')
  useEffect(() => applyCodeFont(codeFont, codeSize), [codeFont, codeSize])
  // The status-bar cat (on by default; switched in Settings).
  const [cat, setCat] = useSetting('cat')
  // The typing aids, as one object: it stays the same object while typing, so the memoised
  // settings row never redraws for it.
  const [aids, setAids] = useState(savedAids)
  // The ghost to race (off by default; the status bar, Settings and Ctrl/⌘+K, then G choose it),
  // and one board run raced this time instead ("race this run"), until the next snippet.
  const [ghostChoice, setGhostChoice] = useSetting('ghost')
  const [raceRun, setRaceRun] = useState<string | null>(null)
  const [firstSnippet] = useState(() => pickSnippet(language.snippets, length))
  // Only the first render's options are used; later snippets get theirs from start().
  const [firstOptions] = useState(() => runOptions(firstSnippet, languageId, aids))
  const { state, elapsed, load: loadSnippet, type, back, move, suggestNav, accept, dismiss, pause, resume } = useTypingTest(firstSnippet, firstOptions)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const focusInput = useCallback(() => inputRef.current?.focus({ preventScroll: true }), [])
  const { run, phase, snippet } = state

  // The ghost is chosen before a run: what's asked for while typing waits for the next one. It's
  // found again after each saved run (`saved`), so a new best is the next run's ghost, but only
  // between runs: the results screen keeps the ghost that was raced.
  const [saved, setSaved] = useState(0)
  const wantedKey = raceRun ? `run:${raceRun}` : ghostChoice
  const [locked, setLocked] = useState({ key: wantedKey, saved })
  // Adjusted while rendering (React's pattern for state that follows other state), not in an effect.
  if (phase === 'ready' && (locked.key !== wantedKey || locked.saved !== saved)) setLocked({ key: wantedKey, saved })
  const racingRun = locked.key.startsWith('run:')
  const wanted: GhostWanted = racingRun ? { runId: locked.key.slice(4) } : (locked.key as GhostChoice)

  const result = useMemo(() => (phase === 'done' ? summarize(run, elapsed, state.samples, state.pausedMs / 1000) : null), [phase, run, elapsed, state.samples, state.pausedMs])

  // Every finished run goes into local history with its keystroke log (src/lib/history.ts).
  // Where the browser won't store it, this resolves to null.
  const [runHistory] = useState(() => openHistory())
  // The signed-in player (from the header's Account), whose runs go to the leaderboard.
  const [player, setPlayer] = useState<{ player: Player | null; siteKey: string | null }>({ player: null, siteKey: null })
  const onPlayer = useCallback((p: Player | null, siteKey: string | null) => setPlayer({ player: p, siteKey }), [])
  const submission = useSubmission(player.player, player.siteKey, state, runHistory)
  // A run saved: on to the leaderboard, and the next run's ghost is looked for again.
  const { submit } = submission
  const onRecorded = useCallback(
    (id: number, record: RunRecord) => {
      submit(id, record)
      setSaved((n) => n + 1)
    },
    [submit],
  )
  const ghostFound = useGhost(wanted, language, snippet, aids, runHistory, onSite, locked.saved)
  const { ghost } = ghostFound
  // How the race went, once the run is done: on the results screen, and kept with the run on this device.
  const raced = useMemo<RacedGhost | null>(
    () => (result && ghost ? { kind: ghost.kind, who: ghost.who, wpm: ghost.wpm, ...raceResult(ghost.track, result.seconds * 1000) } : null),
    [result, ghost],
  )
  // Recording the run, its personal best and the cat's cheer (src/hooks/useRunOutcome.ts).
  const { isBest, best, cheer } = useRunOutcome({
    state,
    result,
    language,
    length,
    aids,
    history: runHistory,
    // Account settings can delete the account with this device's runs, without leaving the typing
    // view: closing it reads history again, as coming back from My runs or Settings does.
    active: view === 'type' && overlay !== 'account',
    onRecorded: onRecorded,
    raced,
  })

  // Where the player is, for the ghost's animation frames: kept current here, read there, so
  // the ghost never makes anything render (docs/performance.md).
  const playerRef = useRef<PlayerClock>({ pos: 0, phase: 'ready', startedAt: 0, pausedAt: 0, pausedMs: 0 })
  useLayoutEffect(() => {
    playerRef.current = { pos: run.pos, phase, startedAt: state.startedAt, pausedAt: state.pausedAt, pausedMs: state.pausedMs }
  })
  const gapRef = useRef<HTMLSpanElement>(null)
  const track = ghost?.track ?? null
  // Stable while the ghost and the caret setting stay the same, so the memoised CodeView isn't redrawn for it.
  const renderGhost = useMemo(
    () =>
      track
        ? (code: React.RefObject<HTMLPreElement | null>, scroller: React.RefObject<HTMLDivElement | null>) => (
            <Suspense fallback={null}>
              <GhostLayer track={track} codeRef={code} scrollerRef={scroller} player={playerRef} gapRef={gapRef} glide={smoothCaret} />
            </Suspense>
          )
        : undefined,
    [track, smoothCaret],
  )

  /** Starts a snippet. A board run raced ("race this run") lasts until another snippet starts; a retry keeps it. */
  const start = useCallback(
    (s: Snippet, changes: { languageId?: string; aids?: TypingAids; race?: string | null } = {}) => {
      setRaceRun(changes.race ?? null)
      loadSnippet(s, runOptions(s, changes.languageId ?? languageId, changes.aids ?? aids))
      focusInput()
    },
    [languageId, aids, loadSnippet, focusInput],
  )
  const next = useCallback(() => start(pickSnippet(language.snippets, length, snippet.name)), [start, language, length, snippet.name])
  const retry = useCallback(() => start(snippet, { race: raceRun }), [start, snippet, raceRun])
  /** From the status bar or the shortcut: a new choice, which also ends racing a board run. */
  const chooseGhost = useCallback(
    (c: GhostChoice) => {
      setRaceRun(null)
      setGhostChoice(c)
    },
    [setGhostChoice],
  )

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

  const closeOverlay = () => {
    setOverlay(null)
    focusInput()
  }
  // Stable, for the memoised header.
  const onAccountOpenChange = useCallback((open: boolean) => setOverlay((o) => (open ? 'account' : o === 'account' ? null : o)), [])

  // Keyboard: the whole page listens, so typing works without clicking first (src/lib/keys.ts).
  // One listener for the page's life reads the latest state and actions from a ref.
  const suggestOpen = !!state.suggest
  const enterAcceptsNow = enterAccepts(state)
  const keyState: Omit<KeyState, 'chordPending'> = {
    typing: view === 'type',
    phase,
    suggestOpen,
    enterAccepts: enterAcceptsNow,
    autoIndent: aids.autoIndent,
    indentSize,
    indentWithTabs: !!language.indentWithTabs,
  }
  const keyActions: KeyActions = {
    setChord,
    toType: () => showView('type'),
    openLanguage: () => setOverlay('language'),
    openTheme: () => setOverlay('theme'),
    openSettings: () => showView('settings'),
    cycleGhost: () => chooseGhost(nextGhost(ghostChoice, onSite)),
    next,
    retry,
    type,
    back,
    move,
    suggestNav,
    accept,
    dismiss,
    focusInput,
  }
  const latest = useRef({ state: keyState, actions: keyActions })
  useLayoutEffect(() => {
    latest.current = { state: keyState, actions: keyActions }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { state: s, actions } = latest.current
      handleKey(e, { ...s, chordPending: chordRef.current }, actions)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => inputRef.current?.focus({ preventScroll: true }), [])

  // The clock only counts while keys can reach the game; time away isn't typing time.
  // It also stops while an overlay or another view is open.
  const focused = usePageFocus()
  useEffect(() => {
    if (focused && overlay === null && view === 'type') resume()
    else pause()
  }, [focused, overlay, view, pause, resume])

  // Switching views; on the site each is a real address, so Back works (src/lib/navigate.ts).
  const showView = (v: View) => {
    if (v === view) return
    setView(v)
    navigate('push', language, v)
    if (v === 'type') requestAnimationFrame(focusInput)
  }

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
      if (readSetting('cat')) void loadCat()
    })
  }, [])
  /**
   * A language link in the about dialog (/python): switch here instead of loading the page
   * again, onto the typing view, as the page it links to would open.
   */
  const aboutLanguage = (path: string) => {
    const id = languageFromPath(path, CATALOG)
    if (!id) return false
    closeOverlay()
    showView('type')
    if (id !== languageId) changeLanguage(id)
    return true
  }
  const cover = phase === 'done' || focused ? null : phase === 'running' ? 'paused' : 'start'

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
    closeOverlay()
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
    setOverlay(null)
    showView('settings')
  }
  const pickTheme = (id: string) => {
    chooseTheme(id)
    closeOverlay()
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
  /**
   * From My runs or a board: type exactly this snippet, switching language and length to match it.
   * `race` races one board run as the ghost, with that run's typing aids, so it's a fair race.
   */
  const typeSnippet = (id: string, name: string, race?: { runId: string; aids: string }) =>
    whenLoaded(id, (lang) => {
      const target = lang.snippets.find((x) => x.name === name)
      if (!target) return
      setLanguageId(lang.id)
      writeSetting('language', lang.id)
      setLengthNow(target.length)
      const raceAids = race ? aidsOf(race.aids) : undefined
      if (raceAids) {
        setAids(raceAids)
        for (const k of ['autoIndent', 'autoClose', 'autocomplete'] as const) writeSetting(k, raceAids[k])
      }
      start(target, { languageId: lang.id, aids: raceAids, race: race?.runId ?? null })
      setView('type')
      navigate('push', lang, 'type')
      requestAnimationFrame(focusInput)
    })
  const pickLanguage = (id: string) => {
    closeOverlay()
    if (id !== languageId) changeLanguage(id)
  }
  /**
   * The length as last chosen, even before React has rendered it: a language that loads after a
   * length change (Back to another language and length, or a board's place) starts a snippet of
   * the new length, so the snippet, the best that's read and the run recorded all agree.
   */
  const lengthNow = useRef(length)
  const setLengthNow = (l: SnippetLength) => {
    lengthNow.current = l
    setLength(l)
    writeSetting('length', l)
  }
  /** Changes the language and (optionally) the length together, once the language has loaded: one snippet, one start. */
  const changePlace = (place: { language: string; length?: SnippetLength }) =>
    whenLoaded(place.language, (lang) => {
      setLanguageId(lang.id)
      writeSetting('language', lang.id)
      if (place.length) setLengthNow(place.length)
      // Only the typing view's address names the language; elsewhere the address stays.
      navigate('replace', lang)
      start(pickSnippet(lang.snippets, lengthNow.current), { languageId: lang.id })
    })
  const changeLanguage = (id: string) => changePlace({ language: id })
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
      setLengthNow(l)
      start(pickSnippet(language.snippets, l))
    })
  const toggleAid = (id: keyof TypingAids) =>
    keepingKeyboardFocus(() => {
      const changed = { ...aids, [id]: !aids[id] }
      setAids(changed)
      writeSetting(id, changed[id])
      start(snippet, { aids: changed })
    })

  // Back and Forward: the address's view, language and length win.
  const onPop = useStableCallback(() => {
    const place = addressPlace()
    setView(place.view)
    navigate('popped', language, place.view)
    const newLength = place.length && place.length !== length ? place.length : undefined
    if (place.language && place.language !== languageId) changePlace({ language: place.language, length: newLength })
    else if (newLength) changeLength(newLength)
  })
  useEffect(() => {
    if (!onSite) return
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [onPop])

  // Fixed identities for the memoised Header and SettingsBar, so typing never redraws them.
  const onView = useStableCallback(showView)
  const openAbout = useStableCallback(() => setOverlay('about'))
  const openTheme = useStableCallback(() => setOverlay('theme'))
  const openLanguage = useStableCallback(() => setOverlay('language'))
  const onLength = useStableCallback(changeLength)
  const onToggleAid = useStableCallback(toggleAid)
  const onNewSnippet = useStableCallback(() => {
    next()
    focusInput()
  })

  // The views behind the header (src/routes.ts), each with what it needs from the app.
  const views: Record<Exclude<View, 'type'>, () => ReactNode> = {
    board: () => (
      <ROUTES.board.Component
        language={languageId}
        length={length}
        onLanguage={changeLanguage}
        onLength={changeLength}
        player={player.player}
        onType={typeSnippet}
        onRace={(lang, name, runId, raceAids) => typeSnippet(lang, name, { runId, aids: raceAids })}
      />
    ),
    runs: () => (
      <ROUTES.runs.Component
        history={runHistory}
        language={languageId}
        length={length}
        onLanguage={changeLanguage}
        onLength={changeLength}
        inAddress={onSite}
        onType={typeSnippet}
        onSettings={() => showView('settings')}
      />
    ),
    settings: () => (
      <ROUTES.settings.Component
        sample={{ name: snippet.name, code: snippet.code, language: language.name, highlight: language.highlight }}
        themeId={themeId}
        onTheme={chooseTheme}
        codeFont={codeFont}
        onCodeFont={setCodeFont}
        codeSize={codeSize}
        onCodeSize={setCodeSize}
        smoothCaret={smoothCaret}
        onSmoothCaret={setSmoothCaret}
        cat={cat}
        onCat={setCat}
        ghost={ghostChoice}
        onGhost={chooseGhost}
        online={onSite}
        history={runHistory}
      />
    ),
  }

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

  return (
    <div className="mx-auto grid max-w-230 gap-4.5" style={{ '--tab-size': indentSize } as React.CSSProperties}>
      {/* Side ads on wide screens; they fade back while a snippet is being typed. */}
      {/* Rails sit in the margins either side of the 920px column, only where both fit; they fade back while typing. */}
      <AdSlot slot="rail" className={cn(RAIL, 'right-[calc(50%+500px)]', phase === 'running' && 'opacity-35')} />
      <AdSlot slot="rail" className={cn(RAIL, 'left-[calc(50%+500px)]', phase === 'running' && 'opacity-35')} />
      {overlay === 'language' && (
        <Suspense fallback={null}>
          <LanguagePicker currentId={languageId} onSelect={pickLanguage} onClose={closeOverlay} />
        </Suspense>
      )}
      {overlay === 'about' && aboutSection && (
        <Suspense fallback={null}>
          <AboutDialog section={aboutSection} onLanguage={aboutLanguage} onClose={closeOverlay} />
        </Suspense>
      )}
      {overlay === 'theme' && (
        <Suspense fallback={null}>
          <ThemePicker currentId={themeId} onPreview={applyTheme} onSelect={pickTheme} onClose={closeTheme} onSettings={themeToSettings} />
        </Suspense>
      )}
      <Header
        view={view}
        onSite={onSite}
        onView={onView}
        onAccountOpenChange={onAccountOpenChange}
        onPlayer={onPlayer}
        history={runHistory}
        hasAbout={!!aboutSection}
        onAbout={openAbout}
        themeName={getTheme(themeId).name}
        themeShortcut={shortcutText('theme')}
        onTheme={openTheme}
        settingsShortcut={shortcutText('settings')}
      />

      {view !== 'type' ? (
        <Suspense fallback={LOADING}>{views[view]()}</Suspense>
      ) : (
        <>
          <SettingsBar
            languageName={language.name}
            languageShortcut={shortcutText('language')}
            onLanguage={openLanguage}
            length={length}
            aids={aids}
            onLength={onLength}
            onToggleAid={onToggleAid}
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
                    assists: aidNames(aids),
                  }}
                  run={run}
                  highlight={language.highlight}
                  onNext={next}
                  onRetry={retry}
                  race={raced}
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
                  overlay={cover}
                  touch={isTouch()}
                  ghost={renderGhost}
                />
              )}

              <div className="statusbar">
                <span style={{ minWidth: `${counterWidths.caret}ch` }}>
                  Ln {line}, Col {col}
                </span>
                <span style={{ minWidth: `${counterWidths.chars}ch` }}>
                  {run.pos} / {run.chars.length} chars
                </span>
                <GhostStatus
                  phase={phase}
                  choice={ghostChoice}
                  racingRun={racingRun}
                  found={ghostFound}
                  online={onSite}
                  onChoice={chooseGhost}
                  gapRef={gapRef}
                  shortcut={shortcutText('ghost')}
                />
                {cat && (
                  <Suspense fallback={<span className="cat-lane" />}>
                    <Cat phase={phase} paused={cover === 'paused'} cheer={cheer} />
                  </Suspense>
                )}
                {/* Personal best is a score too, so it waits for the results screen. */}
                <span className="push">
                  {phase === 'done' &&
                    `best (${[language.name, length, aids.autoClose && 'auto-close', aids.autocomplete && 'autocomplete'].filter(Boolean).join(', ')}): ${best ? `${Math.round(best)} wpm` : '—'}`}
                </span>
                {serviceStatus && serviceStatus !== 'idle' && (
                  <ServiceStatus status={serviceStatus} languageName={language.name} failure={serviceStatus === 'failed' ? service?.failure?.() : undefined} />
                )}
                <span>
                  {language.indentWithTabs ? 'Tab Size' : 'Spaces'}: {indentSize}
                </span>
                <span>UTF-8</span>
              </div>
            </section>
          </RenderMark>

          <p
            className={cn(
              '-mt-1.5 mb-0 flex flex-wrap items-center gap-1 text-sm max-sm:hidden',
              chord || atPending(run) || suggestOpen ? 'text-primary' : 'text-muted-foreground',
            )}
            style={{ visibility: phase === 'done' && !chord ? 'hidden' : undefined }}
          >
            {chord ? (
              <>
                <Kbd>{keys.mod}</Kbd>+<Kbd>K</Kbd> pressed · <Kbd>T</Kbd> theme · any other key cancels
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
                  start typing when you're ready · <Kbd>{keys.mod}</Kbd>+<Kbd>enter</Kbd> new snippet · <Kbd>{keys.mod}</Kbd>+<Kbd>{keys.shift}</Kbd>+<Kbd>L</Kbd> language ·{' '}
                  <Kbd>{keys.mod}</Kbd>+<Kbd>⌫</Kbd> deletes a word
                </>
              ) : (
                <>
                  <Kbd>{keys.mod}</Kbd>+<Kbd>enter</Kbd> new snippet · <Kbd>{keys.mod}</Kbd>+<Kbd>⌫</Kbd> deletes a word · results appear when you finish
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
