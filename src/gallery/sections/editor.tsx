import { useEffect, useRef } from 'react'
import { Cat, CatSprite, type Cheer } from '@/components/Cat'
import { makePin, PIN_INSET } from '@/components/ghostPin'
import { POSES, type Pose } from '@/components/cat/sprite'
import { Section, State, States } from '../Section'

/** A status bar like the editor's, for the cat to live in. */
function Bar({ phase, paused = false, cheer }: { phase: 'ready' | 'running' | 'done'; paused?: boolean; cheer?: Cheer }) {
  return (
    <section className="pane w-full">
      <div className="statusbar">
        <span>Ln 1, Col 1</span>
        <span>0 / 127 chars</span>
        <Cat phase={phase} paused={paused} cheer={cheer} />
        <span>Spaces: 2</span>
        <span>UTF-8</span>
      </div>
    </section>
  )
}

const SAMPLE = 'import json\n\ndef read_config(path):\n    with open(path) as file:\n        return json.load(file)'

/** A few lines of code as the editor draws them, the ghost's pin on letter `at` (placed as GhostLayer places it) and your caret on `caret`. */
function PinOn({ at, caret }: { at: number; caret: number }) {
  const ref = useRef<HTMLPreElement>(null)
  useEffect(() => {
    const code = ref.current
    const letter = code?.querySelectorAll<HTMLElement>('.c')[at]
    if (!code || !letter) return
    const pin = makePin()
    pin.style.transform = `translate(${letter.offsetLeft}px, ${letter.offsetTop + PIN_INSET}px)`
    pin.style.height = `${letter.offsetHeight - 2 * PIN_INSET}px`
    code.appendChild(pin)
    return () => pin.remove()
  }, [at])
  const lines = SAMPLE.split('\n').length
  return (
    <section className="pane w-full">
      <div className="editor">
        <div className="scroller">
          <pre className="gutter" aria-hidden="true">
            {Array.from({ length: lines }, (_, i) => i + 1).join('\n')}
          </pre>
          <pre className="code" ref={ref}>
            {[...SAMPLE].map((ch, i) =>
              ch === '\n' ? (
                <span key={i}>
                  <span className={`c nl${i === caret ? ' cur' : ''}`}>↵</span>
                  {'\n'}
                </span>
              ) : (
                <span key={i} className={`c${i < caret ? ' ok' : ''}${i === caret ? ' cur' : ''}`}>
                  {ch}
                </span>
              ),
            )}
          </pre>
        </div>
      </div>
    </section>
  )
}

/** The ghost's pin (src/components/ghostPin.ts), in its places. */
function GhostPins() {
  return (
    <Section
      id="ghost-pin"
      title="The ghost's pin"
      note="A past run raced beside you (docs/design-system.md, Ghost): a short grey bar with Syncat's ghost on top, moved each frame by GhostLayer. Shorter than your caret and never without its head, so it's told apart by shape, not colour; the head sits in the gap between lines. A hint: the race's gap is on the status bar as text."
    >
      <States>
        <State label="Ahead of you, on a later line">
          <PinOn at={46} caret={14} />
        </State>
        <State label="Neck and neck: your caret on the same letter (yours draws over the bar; the head stays)">
          <PinOn at={30} caret={30} />
        </State>
        <State label="Line 1: the head fits in the editor's top padding">
          <PinOn at={4} caret={0} />
        </State>
      </States>
    </Section>
  )
}

export function Editor() {
  return (
    <>
      <Section
        id="cat"
        title="Syncat, the status-bar cat"
        note="Syncat, a small pixel cat in the status bar's free space (src/components/Cat.tsx). It sits, blinks, walks, grooms and stretches before and after a run, sleeps while you type, wakes and waits if you leave mid-run, dozes if you leave otherwise, and before and after a run it's a button: petting picks a calm reaction (heart, purr, slow blink, kneading), or one from its mood. Hover, focus (Tab) and press the cats below."
      >
        <States>
          <State label="Poses (each pose's first frame)">
            {(Object.keys(POSES) as Pose[]).map((pose) => (
              <span key={pose} className="grid justify-items-center gap-1 text-xs text-muted-foreground">
                <CatSprite pose={pose} />
                {pose}
              </span>
            ))}
          </State>
          <State label="Facing left (walking back)">
            <CatSprite pose="sit" facing={-1} />
          </State>
          <State label="Before a run: a button (hover, focus, press to pet)">
            <Bar phase="ready" />
          </State>
          <State label="While typing: asleep, not a button">
            <Bar phase="running" />
          </State>
          <State label="Run paused (the player left): awake, waiting, a button">
            <Bar phase="running" paused />
          </State>
          <State label="Results, a personal best: hops and sparkles (once, when shown)">
            <Bar phase="done" cheer="best" />
          </State>
          <State label="Results, faster than your usual: a dash across the bar (once, when shown)">
            <Bar phase="done" cheer="fast" />
          </State>
        </States>
      </Section>
      <GhostPins />
    </>
  )
}
