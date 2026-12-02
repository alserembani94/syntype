/**
 * The ghost's pin (docs/design-system.md, Ghost): a 2 px bar with the ghost-cat head on
 * top, drawn from the sprite (`GHOST_HEAD`). GhostLayer moves one in the editor; the
 * gallery shows the same element, so the two can't drift.
 */
import { GHOST_HEAD, gridPath } from './cat/sprite'

const SVG = 'http://www.w3.org/2000/svg'

/** How much shorter than the letter the pin's bar is, at the top and bottom (px): the player's caret spans the letter. */
export const PIN_INSET = 2

/** A new pin (editor.css: .ghost-caret, .ghost-head), decorative. Its place and height are set by whoever shows it. */
export function makePin(): HTMLSpanElement {
  const pin = document.createElement('span')
  pin.className = 'ghost-caret'
  pin.setAttribute('aria-hidden', 'true')
  const head = document.createElementNS(SVG, 'svg')
  head.setAttribute('class', 'ghost-head')
  head.setAttribute('viewBox', `0 0 ${GHOST_HEAD[0].length} ${GHOST_HEAD.length}`)
  head.setAttribute('shape-rendering', 'crispEdges')
  const path = document.createElementNS(SVG, 'path')
  path.setAttribute('d', gridPath(GHOST_HEAD))
  path.setAttribute('fill', 'currentColor')
  head.appendChild(path)
  pin.appendChild(head)
  return pin
}
