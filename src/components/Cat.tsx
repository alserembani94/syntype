/**
 * The status-bar cat (an experiment): a small pixel cat living in the free
 * stretch of the editor's status bar. Before a run and on the results it sits,
 * blinks, and now and then walks a few steps, grooms or stretches; while you
 * type it sleeps, perfectly still. It never reacts to keys, mistakes or speed.
 *
 * - Typing cost: it takes only the run's phase, so it renders when the phase
 *   changes, never per key; no timers run while typing.
 * - Motion: CSS keyframes (frames, editor.css) and the Web Animations API (the
 *   walk), never CSS transitions. Each bout stops by itself within 5 s, and the
 *   Cat switch in the theme dialog turns it off (WCAG 2.2.2). With reduced
 *   motion it only changes pose.
 * - Petting: before and after a run it's a button ("Pet the cat"); during a
 *   run it's decoration, so a stray click can't take focus from the editor.
 */
import { memo, useEffect, useMemo, useRef, useState } from 'react'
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

export const Cat = memo(function Cat({ phase }: { phase: Phase }) {
  const [idlePose, setPose] = useState<Pose>('sit')
  const pose: Pose = phase === 'running' ? 'sleep' : idlePose
  const [facing, setFacing] = useState<1 | -1>(1)
  const [hearts, setHearts] = useState(0)
  const walker = useRef<HTMLSpanElement>(null)
  const body = useRef<HTMLSpanElement>(null)
  /** Where the cat stands, px from the lane's left edge. */
  const x = useRef(0)
  const previous = useRef(phase)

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

  // What the cat does, by phase: asleep while typing; otherwise idle, with a bout of something now and then.
  useEffect(() => {
    const was = previous.current
    previous.current = phase
    const el = walker.current
    let timer: ReturnType<typeof setTimeout> | undefined
    let walk: Animation | undefined
    const after = (ms: number, then: () => void) => {
      timer = setTimeout(then, ms)
    }
    const settle = () => {
      setPose('sit')
      idle()
    }
    const idle = () => after(4000 + Math.random() * 5000, bout)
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
      if (!el || !el.animate || Math.abs(to - from) < 12) return idle()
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

    // While typing it sleeps (drawn from the phase, below) and nothing is scheduled.
    if (phase !== 'running')
      after(0, () => {
        if (reducedMotion()) setPose('sit')
        else if (phase === 'done' && was === 'running') {
          setFacing(1)
          setPose('stretch')
          after(STRETCH_MS, settle)
        } else settle()
      })

    return () => {
      clearTimeout(timer)
      if (walk && el) {
        // Stop where it is.
        x.current = new DOMMatrixReadOnly(getComputedStyle(el).transform).m41
        walk.cancel()
        el.style.transform = `translateX(${x.current}px)`
      }
    }
  }, [phase])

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
      <span ref={walker} className="cat">
        {phase === 'running' ? (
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
