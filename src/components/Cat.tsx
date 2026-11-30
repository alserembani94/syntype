/**
 * The status-bar cat (an experiment): a small pixel cat living in the free
 * stretch of the editor's status bar. Before a run and on the results it sits,
 * blinks, and now and then walks a few steps, grooms or stretches; while you
 * type it sleeps, perfectly still. If you leave mid-run (Paused) it wakes and
 * waits, watching the code; if you leave otherwise it dozes until you're back.
 * It never reacts to keys, mistakes or speed.
 *
 * - Typing cost: it takes only the run's phase, so it renders when the phase
 *   changes, never per key; no timers run while typing.
 * - Motion: CSS keyframes (frames, editor.css) and the Web Animations API (the
 *   walk), never CSS transitions. Each bout stops by itself within 5 s, and the
 *   Cat switch in the theme dialog turns it off (WCAG 2.2.2). With reduced
 *   motion it only changes pose.
 * - Petting: before and after a run, and while paused, it's a button ("Pet the
 *   cat"); while typing it's decoration, so a stray click can't take focus from
 *   the editor.
 */
import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { TestState } from '../lib/typing'
import { CELLS, framePaths, POSES, type Pose } from './cat/sprite'

type Phase = TestState['phase']

/** CSS px per cell. */
const SCALE = 2
const WIDTH = CELLS.w * SCALE
const HEIGHT = CELLS.h * SCALE
/** Walking speed, px a second: an amble. */
const SPEED = 24
/** Nothing that moves by itself lasts longer than this (WCAG 2.2.2 allows 5 s). */
const MAX_BOUT_MS = 4500
const BLINK_MS = 180
const GROOM_MS = 2500
const STRETCH_MS = (POSES.stretch.frames.length / POSES.stretch.fps) * 1000
const PET_MS = 900

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** A pose's frames side by side; editor.css steps through them (`cat-frames`). */
export function CatSprite({ pose, facing = 1 }: { pose: Pose; facing?: 1 | -1 }) {
  const { frames, fps } = POSES[pose]
  const n = frames.length
  const paths = useMemo(() => {
    const all = frames.map((f, i) => framePaths(f, i * CELLS.w))
    return { o: all.map((p) => p.o).join(''), f: all.map((p) => p.f).join(''), e: all.map((p) => p.e).join('') }
  }, [frames])
  const once = pose === 'stretch'
  return (
    <span className="cat-frame" style={{ width: WIDTH, height: HEIGHT, transform: facing < 0 ? 'scaleX(-1)' : undefined }}>
      <svg
        className="cat-sheet"
        width={WIDTH * n}
        height={HEIGHT}
        viewBox={`0 0 ${CELLS.w * n} ${CELLS.h}`}
        shapeRendering="crispEdges"
        aria-hidden="true"
        focusable="false"
        style={n > 1 ? { animation: `cat-frames ${n / fps}s steps(${n}) ${once ? 1 : 'infinite'}` } : undefined}
      >
        <path className="cat-f" d={paths.f} />
        <path className="cat-o" d={paths.o} />
        <path className="cat-e" d={paths.e} />
      </svg>
    </span>
  )
}

const HEART = ['oo.oo', 'ooooo', '.ooo.', '..o..']
const heartPath = HEART.flatMap((row, y) => [...row].map((c, x) => (c === 'o' ? `M${x} ${y}h1v1h-1z` : ''))).join('')

/** Whether the player is away from the page: another window or tab. */
function subscribeAway(onChange: () => void) {
  window.addEventListener('focus', onChange)
  window.addEventListener('blur', onChange)
  document.addEventListener('visibilitychange', onChange)
  return () => {
    window.removeEventListener('focus', onChange)
    window.removeEventListener('blur', onChange)
    document.removeEventListener('visibilitychange', onChange)
  }
}
const isAway = () => document.visibilityState !== 'visible' || !document.hasFocus()

/**
 * What the cat is doing, from the run and the player:
 *   typing   asleep and still (nothing scheduled)
 *   waiting  the run is paused (the player left): it wakes and watches the code
 *   dozing   away before a run or on the results: it naps until they're back
 *   idle     sits, with a bout of something now and then
 */
type Mode = 'typing' | 'waiting' | 'dozing' | 'idle'
/** A quick look at another window doesn't wake or settle the cat. */
const DOZE_AFTER_MS = 1500
const SWISH_MS = (POSES.swish.frames.length / POSES.swish.fps) * 1000

export const Cat = memo(function Cat({ phase, paused }: { phase: Phase; paused: boolean }) {
  // Mid-run, the app's Paused overlay says the player left; otherwise the page's own focus does
  // (on phones the results have no editor to focus, so editor focus would always read as away).
  const away = useSyncExternalStore(subscribeAway, isAway, () => false)
  const mode: Mode = phase === 'running' ? (paused ? 'waiting' : 'typing') : away ? 'dozing' : 'idle'
  const [idlePose, setPose] = useState<Pose>('sit')
  const pose: Pose = mode === 'typing' ? 'sleep' : idlePose
  const [facing, setFacing] = useState<1 | -1>(1)
  const [hearts, setHearts] = useState(0)
  const walker = useRef<HTMLSpanElement>(null)
  const body = useRef<HTMLSpanElement>(null)
  /** Where the cat stands, px from the lane's left edge. */
  const x = useRef(0)
  const previous = useRef<Mode>(mode)

  // Keep the cat inside its lane when the status bar's text takes more room (the results' best).
  useEffect(() => {
    const el = walker.current
    const lane = el?.parentElement
    if (!el || !lane || typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver(() => {
      const room = Math.max(0, lane.clientWidth - WIDTH)
      if (x.current > room) {
        x.current = room
        el.style.transform = `translateX(${room}px)`
      }
    })
    observer.observe(lane)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const was = previous.current
    previous.current = mode
    const el = walker.current
    const still = reducedMotion()
    let timer: ReturnType<typeof setTimeout> | undefined
    let walk: Animation | undefined
    const after = (ms: number, then: () => void) => {
      timer = setTimeout(then, ms)
    }
    /** Wakes with a stretch (from sleep), then does `then`. */
    const wake = (then: () => void) => {
      if (still) return then()
      setFacing(1)
      setPose('stretch')
      after(STRETCH_MS, then)
    }
    const settle = () => {
      setPose('sit')
      if (!still) after(4000 + Math.random() * 5000, bout)
    }
    const bout = () => {
      const r = Math.random()
      if (r < 0.4) {
        setPose('blink')
        after(BLINK_MS, settle)
      } else if (r < 0.75) stroll()
      else if (r < 0.9) {
        setPose('groom')
        after(GROOM_MS, settle)
      } else {
        setPose('stretch')
        after(STRETCH_MS, settle)
      }
    }
    const stroll = () => {
      const room = (el?.parentElement?.clientWidth ?? 0) - WIDTH
      const from = Math.min(x.current, Math.max(0, room))
      const reach = (SPEED * MAX_BOUT_MS) / 1000
      const to = Math.round(Math.max(0, Math.min(room, from + (Math.random() * 2 - 1) * reach)))
      if (!el || !el.animate || Math.abs(to - from) < 12) return settle()
      setFacing(to < from ? -1 : 1)
      setPose('walk')
      walk = el.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], {
        duration: (Math.abs(to - from) / SPEED) * 1000,
        easing: 'linear',
      })
      walk.onfinish = () => {
        x.current = to
        el.style.transform = `translateX(${to}px)`
        walk = undefined
        settle()
      }
    }
    const watch = () => {
      setFacing(1)
      setPose('wait')
      if (!still)
        after(4000 + Math.random() * 5000, () => {
          setPose('swish')
          after(SWISH_MS, watch)
        })
    }
    const asleep = was === 'typing' || was === 'dozing'

    // Typing: asleep (drawn from the mode, above) with nothing scheduled.
    if (mode === 'waiting') after(0, () => (asleep ? wake(watch) : watch()))
    // A hidden tab dozes at once; a quick look elsewhere doesn't.
    else if (mode === 'dozing') after(document.visibilityState === 'visible' ? DOZE_AFTER_MS : 0, () => setPose('sleep'))
    else if (mode === 'idle') after(0, () => (asleep ? wake(settle) : settle()))

    return () => {
      clearTimeout(timer)
      if (walk && el) {
        // Stop where it is.
        x.current = new DOMMatrixReadOnly(getComputedStyle(el).transform).m41
        walk.cancel()
        el.style.transform = `translateX(${x.current}px)`
      }
    }
  }, [mode])

  const pet = () => {
    setHearts((h) => h + 1)
    if (!reducedMotion()) body.current?.animate?.([{ translate: '0 0' }, { translate: '0 -5px' }, { translate: '0 0' }], { duration: 360, easing: 'ease-out' })
  }
  // The heart fades by itself (editor.css); with reduced motion it simply goes after a moment.
  useEffect(() => {
    if (!hearts) return
    const t = setTimeout(() => setHearts(0), PET_MS)
    return () => clearTimeout(t)
  }, [hearts])

  const sprite = (
    <span ref={body} className="cat-body">
      <CatSprite pose={pose} facing={facing} />
      {hearts > 0 && (
        <svg key={hearts} className="cat-heart" width={10} height={8} viewBox="0 0 5 4" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
          <path d={heartPath} />
        </svg>
      )}
    </span>
  )
  return (
    <span className="cat-lane">
      <span ref={walker} className="cat" data-pose={pose}>
        {mode === 'typing' ? (
          <span aria-hidden="true">{sprite}</span>
        ) : (
          // A press doesn't move focus, so petting never takes the keys (or a phone's keyboard) from the editor;
          // Tab still reaches it.
          <button type="button" className="cat-pet" aria-label="Pet the cat" onMouseDown={(e) => e.preventDefault()} onClick={pet}>
            {sprite}
          </button>
        )}
      </span>
    </span>
  )
})
