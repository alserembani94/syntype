/**
 * Syncat, the status-bar cat: a small pixel cat living in the free
 * stretch of the editor's status bar. Before a run and on the results it sits,
 * blinks, and now and then walks a few steps, grooms or stretches; while you
 * type it sleeps, perfectly still. If you leave mid-run (Paused) it wakes and
 * waits, watching the code; if you leave otherwise it dozes until you're back.
 * When the results appear it celebrates (`cheer`): a hop every run, sparkles
 * for a personal best, and a dash across the bar when you beat your usual speed
 * (src/lib/usual.ts). It never reacts while you type.
 *
 * - Typing cost: it takes the run's phase, whether it's paused and the cheer,
 *   so it renders when those change, never per key; no timers run while typing.
 * - Motion: CSS keyframes (the animate-cat-… utilities, tailwind-theme.css) and the Web Animations API (the
 *   walk, hops, dash), never CSS transitions. Each bout stops by itself within
 *   5 s, and the Syncat switch in Settings turns it off (WCAG 2.2.2). With
 *   reduced motion it only changes pose.
 * - Petting: before and after a run, and while paused, it's a button ("Pet the
 *   cat"); while typing it's decoration, so a stray click can't take focus from
 *   the editor.
 */
import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { TestState } from '../lib/typing'
import { CELLS, framePaths, POSES, type Pose } from './cat/sprite'

type Phase = TestState['phase']
/** How the cat greets the results: every run, a personal best, faster than the player's usual, or both. */
export type Cheer = 'done' | 'best' | 'fast' | 'fastBest'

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
const SWISH_MS = (POSES.swish.frames.length / POSES.swish.fps) * 1000
const HOPS_MS = 700
const SPARKLE_MS = 1100
const DASH_MS = 1300
/** A quick look at another window doesn't wake or settle the cat. */
const DOZE_AFTER_MS = 1500

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** A small pixel grid as one SVG path. */
const gridPath = (rows: string[]) => rows.flatMap((row, y) => [...row].map((c, x) => (c === 'o' ? `M${x} ${y}h1v1h-1z` : ''))).join('')
const HEART = ['oo.oo', 'ooooo', '.ooo.', '..o..']
const PURR = ['.oo..', 'o..oo']
const SPARKLE = ['.o.', 'ooo', '.o.']
const SPEED_LINES = ['oooo....', '..oooooo', '........', '.ooooo..']
/** Where the sparkles burst, around the cat (px from its top left). */
const SPARKLES = [
  [-8, -6],
  [30, -10],
  [12, -16],
  [-4, 10],
  [34, 6],
]

/** A pose's frames side by side; animate-cat-frames (tailwind-theme.css) steps through them. */
export function CatSprite({ pose, facing = 1 }: { pose: Pose; facing?: 1 | -1 }) {
  const { frames, fps } = POSES[pose]
  const n = frames.length
  const paths = useMemo(() => {
    const all = frames.map((f, i) => framePaths(f, i * CELLS.w))
    return { o: all.map((p) => p.o).join(''), f: all.map((p) => p.f).join(''), e: all.map((p) => p.e).join('') }
  }, [frames])
  const once = pose === 'stretch'
  return (
    <span className="block overflow-hidden" style={{ width: WIDTH, height: HEIGHT, transform: facing < 0 ? 'scaleX(-1)' : undefined }}>
      <svg
        className={n > 1 ? 'block animate-cat-frames motion-reduce:animate-none' : 'block'}
        width={WIDTH * n}
        height={HEIGHT}
        viewBox={`0 0 ${CELLS.w * n} ${CELLS.h}`}
        shapeRendering="crispEdges"
        aria-hidden="true"
        focusable="false"
        style={n > 1 ? ({ '--cat-frames-s': `${n / fps}s`, '--cat-frames-n': n, '--cat-frames-times': once ? 1 : 'infinite' } as React.CSSProperties) : undefined}
      >
        {/* The fur lights up with the accent when the cat (a button, group/cat) is hovered. */}
        <path className="fill-card group-hover/cat:fill-accent" d={paths.f} />
        <path className="fill-muted-foreground" d={paths.o} />
        <path className="fill-primary" d={paths.e} />
      </svg>
    </span>
  )
}

/** A small decoration drawn from a grid, in the brand colour. */
function Pixels({ rows, className, style }: { rows: string[]; className: string; style?: React.CSSProperties }) {
  return (
    <svg
      className={className}
      style={style}
      width={rows[0].length * SCALE}
      height={rows.length * SCALE}
      viewBox={`0 0 ${rows[0].length} ${rows.length}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <path d={gridPath(rows)} />
    </svg>
  )
}

/**
 * What petting does: a pose for a moment, a small motion of the body, and what floats up.
 * Before and after a run it's one of the calm four at random (never the same twice running);
 * the cat's mood picks instead when it's dozing (a sleepy peek), waiting while the run is
 * paused (a head bump) or on the results of a personal best (a happy hop, once).
 */
type Pet = 'heart' | 'purr' | 'slowBlink' | 'knead' | 'sleepy' | 'bump' | 'happy'
const hop = (px: number): Keyframe[] => [{ translate: '0 0' }, { translate: `0 -${px}px` }, { translate: '0 0' }]
const PETS: Record<Pet, { pose: Pose; ms: number; float?: 'heart' | 'purr'; move?: Keyframe[]; moveMs?: number }> = {
  heart: { pose: 'sit', ms: 900, float: 'heart', move: hop(5), moveMs: 360 },
  happy: { pose: 'wait', ms: 900, float: 'heart', move: hop(10), moveMs: 480 },
  purr: { pose: 'purr', ms: 1200, float: 'purr', move: [0, 1, 0, -1, 0, 1, 0, -1, 0, 1, 0].map((px) => ({ translate: `${px}px 0` })), moveMs: 1000 },
  slowBlink: { pose: 'slowBlink', ms: 1250 },
  knead: { pose: 'knead', ms: 1500 },
  sleepy: { pose: 'sleepy', ms: 1350 },
  bump: { pose: 'bump', ms: 900, move: [{ translate: '0 0' }, { translate: '2px 0' }, { translate: '0 0' }], moveMs: 600 },
}
const CALM: Pet[] = ['heart', 'purr', 'slowBlink', 'knead']
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]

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

export const Cat = memo(function Cat({ phase, paused, cheer = null }: { phase: Phase; paused: boolean; cheer?: Cheer | null }) {
  // Mid-run, the app's Paused overlay says the player left; otherwise the page's own focus does
  // (on phones the results have no editor to focus, so editor focus would always read as away).
  const away = useSyncExternalStore(subscribeAway, isAway, () => false)
  const mode: Mode = phase === 'running' ? (paused ? 'waiting' : 'typing') : away ? 'dozing' : 'idle'
  const [idlePose, setPose] = useState<Pose>('sit')
  const [petting, setPetting] = useState<{ kind: Pet; n: number } | null>(null)
  const pose: Pose = mode === 'typing' ? 'sleep' : petting ? PETS[petting.kind].pose : idlePose
  const [facing, setFacing] = useState<1 | -1>(1)
  const [sparkles, setSparkles] = useState(0)
  const walker = useRef<HTMLSpanElement>(null)
  const body = useRef<HTMLSpanElement>(null)
  /** Where the cat stands, px from the lane's left edge. */
  const x = useRef(0)
  const previous = useRef<Mode>(mode)
  const modeNow = useRef(mode)
  /** The results this cat has already celebrated. */
  const cheered = useRef(false)
  /** Petting: the last reaction, whether one is showing, its timer, and whether this result's happy hop is used. */
  const lastPet = useRef<Pet | null>(null)
  const pettingNow = useRef(false)
  const petTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const happyUsed = useRef(false)
  useEffect(() => () => clearTimeout(petTimer.current), [])
  useEffect(() => {
    modeNow.current = mode
  })

  // Stay inside the lane when the status bar's text takes more room (the results' best):
  // a hop to the new spot, or a quiet move while typing (when it's asleep and nothing moves).
  useEffect(() => {
    const el = walker.current
    const lane = el?.parentElement
    if (!el || !lane || typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver(() => {
      const room = Math.max(0, lane.clientWidth - WIDTH)
      if (x.current <= room) return
      const from = x.current
      x.current = room
      el.style.transform = `translateX(${room}px)`
      if (modeNow.current !== 'typing' && !reducedMotion() && el.animate) {
        el.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${room}px)` }], { duration: 320, easing: 'ease-out' })
        body.current?.animate?.([{ translate: '0 0' }, { translate: '0 -8px', offset: 0.45 }, { translate: '0 0' }], { duration: 320 })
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
    const timers: ReturnType<typeof setTimeout>[] = []
    const moves: Animation[] = []
    const after = (ms: number, then: () => void) => {
      timers.push(setTimeout(then, ms))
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
      if (pettingNow.current) return settle()
      const room = (el?.parentElement?.clientWidth ?? 0) - WIDTH
      const from = Math.min(x.current, Math.max(0, room))
      const reach = (SPEED * MAX_BOUT_MS) / 1000
      const to = Math.round(Math.max(0, Math.min(room, from + (Math.random() * 2 - 1) * reach)))
      if (!el || !el.animate || Math.abs(to - from) < 12) return settle()
      setFacing(to < from ? -1 : 1)
      setPose('walk')
      const walk = el.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], {
        duration: (Math.abs(to - from) / SPEED) * 1000,
        easing: 'linear',
      })
      moves.push(walk)
      walk.onfinish = () => {
        x.current = to
        el.style.transform = `translateX(${to}px)`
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
    /** Two happy hops, eyes up; with reduced motion just the pose. */
    const hops = (then: () => void) => {
      setFacing(1)
      setPose('wait')
      if (!still && body.current?.animate) {
        const keys = [0, -6, 0, -4, 0].map((y) => ({ translate: `0 ${y}px` }))
        moves.push(body.current.animate(keys, { duration: HOPS_MS, easing: 'ease-out' }))
      }
      after(HOPS_MS, then)
    }
    const burst = () => {
      setSparkles((n) => n + 1)
      after(SPARKLE_MS, () => setSparkles(0))
    }
    /** A sprint to the far end of the status bar and back, with speed lines. */
    const dash = (then: () => void) => {
      const bar = el?.closest('.statusbar')
      const lane = el?.parentElement
      if (still || !el?.animate || !bar || !lane) return then()
      const from = x.current
      const far = Math.max(from, bar.getBoundingClientRect().right - lane.getBoundingClientRect().left - WIDTH - 10)
      setFacing(1)
      setPose('dash')
      const run = el.animate(
        [
          { transform: `translateX(${from}px)` },
          { transform: `translateX(${far}px)`, offset: 0.46, easing: 'ease-in-out' },
          { transform: `translateX(${far}px)`, offset: 0.54 },
          { transform: `translateX(${from}px)` },
        ],
        { duration: DASH_MS, easing: 'ease-in' },
      )
      moves.push(run)
      after(DASH_MS / 2, () => setFacing(-1))
      run.onfinish = () => {
        el.style.transform = `translateX(${from}px)`
        setFacing(1)
        then()
      }
    }
    const celebrate = (kind: Cheer) => {
      const end = () => {
        if (kind === 'best' || kind === 'fastBest') burst()
        settle()
      }
      if (kind === 'fast' || kind === 'fastBest') dash(() => hops(end))
      else hops(end)
    }
    const asleep = was === 'typing' || was === 'dozing'
    if (phase !== 'done') cheered.current = false
    if (phase !== 'done') happyUsed.current = false

    // Typing: asleep (drawn from the mode, above) with nothing scheduled.
    if (mode === 'waiting') after(0, () => (asleep ? wake(watch) : watch()))
    // A hidden tab dozes at once; a quick look elsewhere doesn't.
    else if (mode === 'dozing') after(document.visibilityState === 'visible' ? DOZE_AFTER_MS : 0, () => setPose('sleep'))
    else if (mode === 'idle') {
      if (phase === 'done' && cheer && !cheered.current) {
        cheered.current = true
        after(0, () => celebrate(cheer))
      } else if (phase === 'done' && !cheer && was === 'typing') after(0, () => setPose('sit')) // the cheer is on its way
      else after(0, () => (asleep ? wake(settle) : settle()))
    }

    return () => {
      timers.forEach(clearTimeout)
      const moving = moves.find((m) => m.playState === 'running' && (m.effect as KeyframeEffect | null)?.target === el)
      if (moving && el) {
        // Stop where it is.
        x.current = new DOMMatrixReadOnly(getComputedStyle(el).transform).m41
        el.style.transform = `translateX(${x.current}px)`
      }
      moves.forEach((m) => m.cancel())
    }
  }, [mode, phase, cheer])

  const pet = () => {
    const best = phase === 'done' && (cheer === 'best' || cheer === 'fastBest')
    // A pet during a reaction restarts it rather than stacking another.
    const kind: Pet = petting
      ? petting.kind
      : mode === 'dozing' || idlePose === 'sleep'
        ? 'sleepy'
        : mode === 'waiting'
          ? 'bump'
          : best && !happyUsed.current
            ? 'happy'
            : pick(CALM.filter((k) => k !== lastPet.current))
    if (kind === 'happy') happyUsed.current = true
    if (CALM.includes(kind)) lastPet.current = kind
    const { ms, move, moveMs } = PETS[kind]
    // The cat's own walk waits while it's petted.
    walker.current?.getAnimations?.().forEach((a) => a.pause())
    body.current?.getAnimations?.().forEach((a) => a.cancel())
    if (move && !reducedMotion()) body.current?.animate?.(move, { duration: moveMs, easing: 'ease-out' })
    pettingNow.current = true
    setPetting((p) => ({ kind, n: (p?.n ?? 0) + 1 }))
    clearTimeout(petTimer.current)
    petTimer.current = setTimeout(() => {
      pettingNow.current = false
      setPetting(null)
      walker.current?.getAnimations?.().forEach((a) => a.play())
    }, ms)
  }

  const sprite = (
    // The cat-… names without styles are markers for tests (cat.browser.test.tsx); the utilities draw it.
    // Colours are roles, so it follows every theme; with reduced motion nothing floats, everything just shows.
    <span ref={body} className="relative block group-active/cat:translate-y-px">
      {pose === 'dash' && (
        // The "you're fast" sprint: speed lines trail behind.
        <Pixels
          rows={SPEED_LINES}
          className={facing > 0 ? 'cat-speed absolute top-1.5 right-full fill-primary' : 'cat-speed absolute top-1.5 left-full -scale-x-100 fill-primary'}
        />
      )}
      <CatSprite pose={pose} facing={facing} />
      {petting && PETS[petting.kind].float === 'heart' && (
        <Pixels key={petting.n} rows={HEART} className="cat-heart absolute -top-2 left-5.5 animate-cat-heart fill-primary motion-reduce:animate-none" />
      )}
      {petting && PETS[petting.kind].float === 'purr' && (
        <span key={petting.n}>
          <Pixels rows={PURR} className="cat-purr absolute -top-1 left-6 animate-cat-purr fill-muted-foreground opacity-0 motion-reduce:animate-none motion-reduce:opacity-100" />
          <Pixels
            rows={PURR}
            className="cat-purr absolute top-0 left-7 animate-cat-purr fill-muted-foreground opacity-0 motion-reduce:animate-none motion-reduce:opacity-100"
            style={{ animationDelay: '350ms' }}
          />
        </span>
      )}
      {sparkles > 0 &&
        // A personal best's sparkles.
        SPARKLES.map(([left, top], i) => (
          <Pixels
            key={`${sparkles}-${i}`}
            rows={SPARKLE}
            className="cat-sparkle absolute animate-cat-sparkle fill-primary opacity-0 motion-reduce:animate-none motion-reduce:opacity-100"
            style={{ left, top, animationDelay: `${i * 60}ms` }}
          />
        ))}
    </span>
  )
  return (
    // The lane (the status bar's free stretch, editor.css) keeps the cat off the code.
    <span className="cat-lane">
      <span ref={walker} className="cat absolute -bottom-1 left-0" data-pose={pose} data-pet={petting?.kind} data-sparkles={sparkles > 0 || undefined}>
        {mode === 'typing' ? (
          <span aria-hidden="true">{sprite}</span>
        ) : (
          // A press doesn't move focus, so petting never takes the keys (or a phone's keyboard) from the editor;
          // Tab still reaches it.
          <button
            type="button"
            className="cat-pet group/cat block cursor-pointer rounded-sm focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
            aria-label="Pet Syncat"
            onMouseDown={(e) => e.preventDefault()}
            onClick={pet}
          >
            {sprite}
          </button>
        )}
      </span>
    </span>
  )
})
