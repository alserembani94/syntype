import { describe, expect, it } from 'vitest'
import { LANGUAGES } from '../languages'
import { play } from '../test/harness'
import { ENGINE_VERSION, encodeLog } from './runcore'
import { buildReplay, frameAt } from './replay'
import { gapSeconds, ghostAt, ghostTrack, raceResult } from './ghost'

const lang = LANGUAGES.find((l) => l.id === 'typescript')!
const snippet = lang.snippets.find((s) => s.length === 'medium')!
const aids = { autoIndent: true, autoClose: true, autocomplete: true }
// A typist who makes mistakes and fixes them, so the ghost goes back as well as forward.
const original = play(lang, snippet, { acceptSuggestions: true, service: true, typist: { seed: 7, typos: 0.06 } })
const replay = buildReplay(lang, snippet, aids, encodeLog(original.log), { engine: ENGINE_VERSION })
const track = ghostTrack(replay)
const n = replay.frame(replay.times.length - 1).run.chars.length

describe('ghost track', () => {
  it('is where the replay is, at every moment: going back where the typist went back', () => {
    let wentBack = false
    for (let t = -100; t <= track.duration + 500; t += 37) {
      const at = ghostAt(track, t)
      expect(at, `t=${t}`).toBe(frameAt(replay, t).run.pos)
    }
    for (let i = 1; i < track.positions.length; i++) if (track.positions[i] < track.positions[i - 1]) wentBack = true
    expect(wentBack).toBe(true)
  })

  it('starts at the top (its first key lands at 0 ms) and ends at the end of the snippet', () => {
    expect(ghostAt(track, -1)).toBe(0)
    expect(ghostAt(track, track.duration)).toBe(n)
    expect(track.duration).toBe(replay.duration)
  })

  it('knows when the ghost first reached each place', () => {
    expect(track.reached[0]).toBe(0)
    expect(track.reached[n]).toBe(track.duration)
    for (let p = 1; p <= n; p++) {
      expect(track.reached[p]).toBeGreaterThanOrEqual(track.reached[p - 1])
      // At that moment the ghost is at p or past it; a moment before, it had never been that far.
      expect(ghostAt(track, track.reached[p])).toBeGreaterThanOrEqual(p)
    }
  })
})

describe('the gap in seconds', () => {
  const p = Math.floor(n / 2)
  const when = track.reached[p]

  it('is zero when you reach a place as the ghost did', () => {
    expect(gapSeconds(track, p, when)).toBe(0)
  })

  it('is positive when you are behind and negative when you are ahead', () => {
    expect(gapSeconds(track, p, when + 1500)).toBeCloseTo(1.5)
    expect(gapSeconds(track, p, when - 800)).toBeCloseTo(-0.8)
  })

  it('at the start, before either has typed, is no gap', () => {
    expect(gapSeconds(track, 0, 0)).toBe(0)
  })
})

describe('the race', () => {
  it('is won by finishing sooner, by the difference in seconds', () => {
    expect(raceResult(track, track.duration - 2400)).toEqual({ won: true, seconds: 2.4 })
    expect(raceResult(track, track.duration + 9100)).toEqual({ won: false, seconds: 9.1 })
  })

  it('a dead heat counts as a win', () => {
    expect(raceResult(track, track.duration)).toEqual({ won: true, seconds: 0 })
  })
})

describe('the ghost’s clock and the gap’s words', () => {
  it('runs on the player’s typing time: nothing before the first key, and pauses don’t count', async () => {
    const { typingMs } = await import('./ghost')
    const p = { pos: 0, phase: 'running' as const, startedAt: 1000, pausedAt: 0, pausedMs: 0 }
    expect(typingMs({ ...p, phase: 'ready' }, 5000)).toBe(0)
    expect(typingMs(p, 4000)).toBe(3000)
    // Paused at 3000 after 500 ms paused earlier: frozen at 1500, whatever the time now.
    expect(typingMs({ ...p, pausedAt: 3000, pausedMs: 500 }, 9000)).toBe(1500)
  })

  it('says behind, ahead or level, to a tenth of a second', async () => {
    const { gapText } = await import('./ghostChoice')
    expect(gapText(1.26)).toBe('1.3 s behind')
    expect(gapText(-0.8)).toBe('0.8 s ahead')
    expect(gapText(0.04)).toBe('level')
  })
})
