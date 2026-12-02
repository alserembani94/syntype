/**
 * The ghost in the editor (docs/rounds/2026-12-02-ghost.md, S5–S9): a dashed box
 * around the letter the ghost is on, a marker at the editor's edge when it's out
 * of view, and the gap in seconds on the status bar.
 *
 * Nothing here re-renders while you type. One animation-frame loop reads where
 * you are (`player`, a ref the app keeps current) and moves the box and writes
 * the texts directly, as CodeView moves the smooth caret. Loaded on demand, only
 * when a ghost is raced.
 */
import { useEffect, useRef, type RefObject } from 'react'
import { gapSeconds, typingMs, type GhostTrack, type PlayerClock } from '../lib/ghost'
import { gapText } from '../lib/ghostChoice'

interface Props {
  track: GhostTrack
  /** The code element CodeView renders: the box goes inside it, sharing its letters' coordinates. */
  codeRef: RefObject<HTMLPreElement | null>
  scrollerRef: RefObject<HTMLDivElement | null>
  player: RefObject<PlayerClock>
  /** The status bar's gap text, written here. */
  gapRef: RefObject<HTMLSpanElement | null>
  /** Glide between letters (the smooth caret's setting); off, or with reduced motion, it moves letter to letter. */
  glide: boolean
}

export function GhostLayer({ track, codeRef, scrollerRef, player, gapRef, glide }: Props) {
  const markerRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const code = codeRef.current
    const scroller = scrollerRef.current
    if (!code || !scroller) return
    const box = document.createElement('span')
    box.className = 'ghost-caret'
    box.style.opacity = '0'
    box.setAttribute('aria-hidden', 'true')
    code.appendChild(box)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    // The letters, found once (CodeView keeps the same elements while you type).
    let letters: HTMLElement[] = []
    const letter = (i: number) => {
      if (!letters[i]?.isConnected) letters = [...code.querySelectorAll<HTMLElement>('.c')]
      return letters[Math.min(i, letters.length - 1)]
    }
    const lineOf = (el: HTMLElement) => Math.round(el.offsetTop / el.offsetHeight) + 1
    let shownGap = ''
    let shownPlace = ''
    let shownMarker = ''
    let frame = 0
    const tick = () => {
      frame = requestAnimationFrame(tick)
      const p = player.current
      if (p.phase !== 'running') {
        // Nothing to race yet, or the race is over: hidden, and nothing measured.
        if (box.style.opacity !== '0') {
          box.style.opacity = '0'
          if (markerRef.current) markerRef.current.hidden = true
          if (gapRef.current) gapRef.current.textContent = ''
          shownGap = shownMarker = shownPlace = ''
        }
        return
      }
      const t = typingMs(p, performance.now())
      const { times, positions } = track
      // The change showing at t, and the next one (for gliding towards it).
      let lo = 0
      let hi = times.length - 1
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1
        if (times[mid] <= t) lo = mid
        else hi = mid - 1
      }
      const pos = positions[lo]
      const here = letter(pos)
      if (!here) return
      let x = here.offsetLeft
      const y = here.offsetTop
      const next = lo + 1 < times.length ? letter(positions[lo + 1]) : null
      if (glide && !reduced.matches && next && next.offsetTop === y && positions[lo + 1] === pos + 1) {
        const f = Math.min(1, (t - times[lo]) / Math.max(1, times[lo + 1] - times[lo]))
        x += (next.offsetLeft - x) * f
      }
      // Written only when something changed: an unchanged style still makes the browser restyle.
      const place = `translate(${x.toFixed(1)}px, ${y}px)|${here.offsetWidth}|${here.offsetHeight}`
      if (place !== shownPlace) {
        shownPlace = place
        box.style.transform = `translate(${x.toFixed(1)}px, ${y}px)`
        box.style.width = `${here.offsetWidth}px`
        box.style.height = `${here.offsetHeight}px`
      }
      if (box.style.opacity !== '1') box.style.opacity = '1'

      // Out of view: say where, at the edge it's beyond.
      const top = code.offsetTop + y - scroller.scrollTop
      const where = top < 0 ? 'up' : top + here.offsetHeight > scroller.clientHeight ? 'down' : ''
      const marker = where ? `${where}:${lineOf(here)}` : ''
      if (marker !== shownMarker && markerRef.current) {
        shownMarker = marker
        const m = markerRef.current
        m.hidden = !marker
        m.dataset.edge = where
        m.textContent = marker ? `ghost ${where === 'up' ? '↑' : '↓'} line ${lineOf(here)}` : ''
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
    }
  }, [track, codeRef, scrollerRef, player, gapRef, glide])

  return <span ref={markerRef} className="ghost-marker" hidden aria-hidden="true" />
}
