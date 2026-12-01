/**
 * The language service's status in the status bar, like VS Code's: starting,
 * ready, or unavailable (and why), explained in a Tip rather than a `title`
 * (rule A4), so keyboard users can read it too. Memoised on its strings: the
 * status bar renders on every keystroke, this doesn't.
 */
import { memo } from 'react'
import { Button } from '@/components/ui/button'
import { Tip } from '@/components/composites/tip'
import { cn } from '@/lib/utils'

interface Props {
  status: 'starting' | 'ready' | 'failed'
  languageName: string
  /** Why it couldn't start, when it failed. */
  failure?: string
}

/** The bar's status colours (as editor.css's .service.starting and .service.failed), kept on hover. */
const TONES: Record<Props['status'], string> = {
  starting: 'text-primary hover:text-primary',
  failed: 'text-destructive hover:text-destructive',
  ready: 'text-muted-foreground hover:text-muted-foreground',
}

const LABELS: Record<Props['status'], (name: string) => string> = {
  starting: (name) => `${name} autocomplete starting…`,
  failed: (name) => `${name} autocomplete unavailable, using basic suggestions`,
  ready: (name) => `${name} autocomplete`,
}

export const ServiceStatus = memo(function ServiceStatus({ status, languageName, failure }: Props) {
  return (
    <Tip label={status === 'failed' ? `Couldn't start: ${failure ?? 'unknown reason'}` : "Type-aware suggestions from the language's own service"}>
      {/* The bar's colours and font, kept on hover; hover shows as a solid underline. The label
          wraps on narrow screens (A8), and the button is at least 24 px tall (A3) without
          growing the bar. A press (mouse or touch) leaves focus in
          the editor, so it never pauses a run, closes a phone's keyboard or takes the next space;
          Tab still reaches it. */}
      <Button
        variant="ghost"
        size="xs"
        preventFocusOnPress
        className={cn('service -my-1 h-auto min-h-6 px-0 text-left font-normal whitespace-normal underline decoration-dotted underline-offset-4 hover:bg-transparent hover:decoration-solid dark:hover:bg-transparent', TONES[status])}
      >
        {LABELS[status](languageName)}
      </Button>
    </Tip>
  )
})
