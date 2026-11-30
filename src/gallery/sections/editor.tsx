import { Cat, CatSprite, type Cheer } from '@/components/Cat'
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

export function Editor() {
  return (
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
  )
}
