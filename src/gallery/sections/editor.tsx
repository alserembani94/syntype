import { Cat, CatSprite } from '@/components/Cat'
import { POSES, type Pose } from '@/components/cat/sprite'
import { Section, State, States } from '../Section'

/** A status bar like the editor's, for the cat to live in. */
function Bar({ phase }: { phase: 'ready' | 'running' }) {
  return (
    <section className="pane w-full">
      <div className="statusbar">
        <span>Ln 1, Col 1</span>
        <span>0 / 127 chars</span>
        <Cat phase={phase} />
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
      title="Status-bar cat"
      note="An experiment: a small pixel cat in the status bar's free space (src/components/Cat.tsx). It sits, blinks, walks, grooms and stretches before and after a run, sleeps while you type, and before and after a run it's a button: petting shows a heart. Hover, focus (Tab) and press the cats below."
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
      </States>
    </Section>
  )
}
