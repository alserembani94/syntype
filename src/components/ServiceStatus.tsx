/**
 * The language service's status in the status bar, like VS Code's: starting,
 * ready, or unavailable (and why), explained in a Tip rather than a `title`
 * (rule A4), so keyboard and touch users can read it too. Memoised on its
 * strings: the status bar renders on every keystroke, this doesn't.
 */
import { memo } from 'react'
import { Button } from '@/components/ui/button'
import { Tip } from '@/components/composites/tip'

interface Props {
  status: 'starting' | 'ready' | 'failed'
  label: string
  /** Why it couldn't start, when it failed. */
  failure?: string
}

export const ServiceStatus = memo(function ServiceStatus({ status, label, failure }: Props) {
  return (
    <Tip label={status === 'failed' ? `Couldn't start: ${failure ?? 'unknown reason'}` : "Type-aware suggestions from the language's own service"}>
      {/* The bar's colours (editor.css: .service.starting, .service.failed) and font; the button
          only adds focus, a 24 px target that doesn't grow the bar, and the tip's dotted underline. */}
      <Button
        variant="ghost"
        size="xs"
        className={`service ${status} -my-1 h-6 px-0 font-normal underline decoration-dotted underline-offset-4 hover:bg-transparent`}
      >
        {label}
      </Button>
    </Tip>
  )
})
