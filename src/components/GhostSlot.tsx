/** The editor's ghost (GhostLayer), loaded on demand: fetched only when a ghost is raced. */
import { lazy, Suspense, type ComponentProps } from 'react'

const GhostLayer = lazy(() => import('./GhostLayer').then((m) => ({ default: m.GhostLayer })))

export function GhostSlot(props: ComponentProps<typeof GhostLayer>) {
  return (
    <Suspense fallback={null}>
      <GhostLayer {...props} />
    </Suspense>
  )
}
