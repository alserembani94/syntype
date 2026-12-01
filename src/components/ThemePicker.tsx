import { useEffect, useRef } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Picker } from '@/components/composites/picker'
import { THEME_SECTIONS, THEMES, type Theme } from '../themes'
import { fuzzyMatch } from '../lib/suggest'
import { Swatch } from './ThemeSwatch'

interface Props {
  currentId: string
  /** Shows a theme while it's highlighted; closing without choosing puts the saved one back. */
  onPreview: (id: string) => void
  onSelect: (id: string) => void
  onClose: () => void
  /** Opens Settings: the font, the caret, Syncat and the rest. */
  onSettings: () => void
}

/** Searches that list the themes meeting WCAG AA. */
const AA_WORDS = ['wcag', 'accessible', 'accessibility', 'aa']

function matches(theme: Theme, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return (
    theme.name.toLowerCase().includes(q) ||
    theme.section.toLowerCase().includes(q) ||
    (theme.credit ?? '').toLowerCase().includes(q) ||
    (theme.wcag === 'AA' && AA_WORDS.some((w) => w.startsWith(q) || q.startsWith(w))) ||
    fuzzyMatch(q, theme.name) !== null
  )
}

/**
 * How long a row must stay highlighted before the page previews it, so
 * sweeping the mouse or holding an arrow key over the list doesn't flash
 * every theme on the way.
 */
export const PREVIEW_DELAY_MS = 350

const sectionOf = (t: Theme) => t.section
const idOf = (t: Theme) => t.id
const textOf = (t: Theme) => t.name

/** The theme list, opened from the theme button in the footer. */
export function ThemePicker({ currentId, onPreview, onSelect, onClose, onSettings }: Props) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // A preview still waiting when the picker closes must not land afterwards.
  useEffect(() => () => clearTimeout(timer.current), [])
  const preview = (id: string) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => onPreview(id), PREVIEW_DELAY_MS)
  }

  return (
    <Picker
      label="Choose a theme"
      placeholder="Theme…"
      items={THEMES}
      sections={THEME_SECTIONS}
      sectionOf={sectionOf}
      idOf={idOf}
      textOf={textOf}
      matches={matches}
      currentId={currentId}
      onActive={(t) => preview(t.id)}
      onSelect={onSelect}
      onClose={onClose}
      empty="No theme matches."
      footer={
        <Button variant="link" size="sm" className="justify-self-start px-0" onPress={onSettings}>
          More settings: code font, caret, Syncat…
        </Button>
      }
      renderItem={(theme) => (
        <>
          <span className="font-mono">{theme.name}</span>
          {theme.wcag === 'AA' && (
            <>
              <Badge variant="outline" aria-hidden="true" className="h-4 rounded-sm px-1 font-mono text-2xs text-muted-foreground">
                WCAG AA
              </Badge>
              <span className="sr-only">, meets WCAG AA contrast</span>
            </>
          )}
          {theme.credit && <span className="text-xs text-muted-foreground">{theme.credit}</span>}
          <span className="ml-auto flex gap-1.5">
            {(theme.swatches ?? [theme.id]).map((id) => (
              <Swatch key={id} themeId={id} />
            ))}
          </span>
        </>
      )}
    />
  )
}
