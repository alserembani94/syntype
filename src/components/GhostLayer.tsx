/**
 * The ghost in the editor (docs/rounds/2026-12-02-ghost.md, S5–S9): a dashed box
 * around the letter the ghost is on, a marker at the editor's edge when it's out
 * of view, and the gap in seconds on the status bar.
 *
 * Nothing here re-renders while you type. While a run is on, one animation-frame
 * loop reads where you are (`player`, a ref the app keeps current), measures,
 * then moves the box and writes the texts directly, as CodeView moves the smooth
 * caret: every layout read comes before any write, and a style is written only
 * when it changed. Loaded on demand, only when a ghost is raced.
 */
import { useEffect, useRef, type RefObject } from 'react'
import { gapSeconds, typingMs, type GhostTrack, type PlayerClock } from '../lib/ghost'
import { gapText } from '../lib/ghostChoice'
import { indexAt } from '../lib/timeline'

interface Props {
  track: GhostTrack
  /** Each place's line in the snippet (lineTable), for the marker: from the text, not the layout. */
  lines: number[]
  /** A run is on: the loop runs only then. */
  running: boolean
  /** The code element CodeView renders: the box goes inside it, sharing its letters' coordinates. */
  codeRef: RefObject<HTMLPreElement | null>
  scrollerRef: RefObject<HTMLDivElement | null>
  player: RefObject<PlayerClock>
  /** The status bar's gap text, written here. */
  gapRef: RefObject<HTMLSpanElement | null>
  /** Glide between letters (the smooth caret's setting); off, or with reduced motion, it moves letter to letter. */
  glide: boolean
}

export function GhostLayer({ track, lines, running, codeRef, scrollerRef, player, gapRef, glide }: Props) {
  const markerRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const code = codeRef.current
    const scroller = scrollerRef.current
    const marker = markerRef.current
    if (!code || !scroller || !running) return
    const box = document.createElement('span')
    box.className = 'ghost-caret'
    box.setAttribute('aria-hidden', 'true')
    code.appendChild(box)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    // The letters, found once (CodeView keeps the same elements while you type).
    let letters: HTMLElement[] = []
    const letter = (i: number) => {
      if (!letters[i]?.isConnected) letters = [...code.querySelectorAll<HTMLElement>('.c')]
      return letters[Math.min(i, letters.length - 1)]
    }
    let shownPlace = ''
    let shownMarker = ''
    let shownGap = ''
    let frame = 0
    const tick = () => {
      frame = requestAnimationFrame(tick)
      const p = player.current
      const t = typingMs(p, performance.now())
      const { times, positions } = track
      // The change showing at t, and the next one (for gliding towards it).
      const at = indexAt(times, t)
      const pos = positions[at]
      const here = letter(pos)
      if (!here) return
      const next = at + 1 < times.length && positions[at + 1] === pos + 1 ? letter(pos + 1) : null

      // Every read first: the letters' boxes and the scroll position.
      const x0 = here.offsetLeft
      const y = here.offsetTop
      const w = here.offsetWidth
      const h = here.offsetHeight
      const nextX = next && next.offsetTop === y ? next.offsetLeft : null
      const top = code.offsetTop + y - scroller.scrollTop
      const viewHeight = scroller.clientHeight

      // Then the writes, each only when it changed: an unchanged style still makes the browser restyle.
      let x = x0
      if (glide && !reduced.matches && nextX !== null) x += (nextX - x0) * Math.min(1, (t - times[at]) / Math.max(1, times[at + 1] - times[at]))
      const place = `${x.toFixed(1)}|${y}|${w}|${h}`
      if (place !== shownPlace) {
        shownPlace = place
        box.style.transform = `translate(${x.toFixed(1)}px, ${y}px)`
        box.style.width = `${w}px`
        box.style.height = `${h}px`
      }
      // Out of view: say where, at the edge it's beyond.
      const edge = top < 0 ? 'up' : top + h > viewHeight ? 'down' : ''
      const said = edge ? `ghost ${edge === 'up' ? '↑' : '↓'} line ${lines[Math.min(pos, lines.length - 1)]}` : ''
      if (said !== shownMarker && marker) {
        shownMarker = said
        marker.hidden = !said
        marker.dataset.edge = edge
        marker.textContent = said
      }
      const gap = gapText(gapSeconds(track, p.pos, t))
      if (gap !== shownGap && gapRef.current) {
        shownGap = gap
        gapRef.current.textContent = gap
      }
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      box.remove()
      if (marker) marker.hidden = true
    }
  }, [track, lines, running, codeRef, scrollerRef, player, gapRef, glide])

  return <span ref={markerRef} className="ghost-marker" hidden aria-hidden="true" />
}
