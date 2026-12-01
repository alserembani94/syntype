/**
 * Marks a region whose renders are counted: by the render test
 * (src/typing-renders.browser.test.tsx, in a development build) and by
 * `npm run measure:renders` (scripts/visual/renders.ts, in the profiling build,
 * PROFILE=1). React's <Profiler> does nothing in the normal production build;
 * in those two, each render's time is recorded in window.__renders, so they
 * can see which regions render while typing.
 */
import { Profiler, type ReactNode } from 'react'

type Recorded = { __renders?: [id: string, ms: number][] }

const record = (id: string, _phase: string, actualMs: number) => {
  ;((window as Recorded).__renders ??= []).push([id, actualMs])
}

export function RenderMark({ id, children }: { id: string; children: ReactNode }) {
  return (
    <Profiler id={id} onRender={record}>
      {children}
    </Profiler>
  )
}
