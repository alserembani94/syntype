/**
 * The ghost control's menu (docs/rounds/2026-12-02-ghost.md, S11): the status bar's
 * button and a menu of what to race, Off · Your best · The leader, one of them
 * checked. Loaded on demand; until it arrives, GhostStatus shows the same button, inert.
 */
import type { ReactNode } from 'react'
import { GhostIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { GHOST_CHOICES, GHOST_LABELS, type GhostChoice } from '@/lib/ghostChoice'

const WHAT: Record<GhostChoice, string> = {
  off: 'Just you and the code',
  best: 'Your fastest kept run on this snippet, with these typing aids',
  leader: '#1 on the leaderboard for this snippet and these typing aids',
}

export interface GhostMenuProps {
  choice: GhostChoice
  /** There's a leaderboard to race (not in the game artifact). */
  online: boolean
  onChoice: (c: GhostChoice) => void
  /** The button's text: what's raced, or why not. Its accessible name too, so it starts with "Ghost". */
  label: ReactNode
  shortcut: string
  /** The button's classes (the status bar's look). */
  className?: string
}

export function GhostMenu({ choice, online, onChoice, label, shortcut, className }: GhostMenuProps) {
  const choices = GHOST_CHOICES.filter((c) => online || c !== 'leader')
  // Without a leaderboard, a saved "the leader" races your best, and shows as that.
  const shown = !online && choice === 'leader' ? 'best' : choice
  return (
    <DropdownMenuTrigger>
      <Button variant="ghost" size="xs" className={className}>
        <GhostIcon data-icon="inline-start" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </Button>
      <DropdownMenu
        placement="top start"
        className="w-72"
        selectionMode="single"
        selectedKeys={[shown]}
        disallowEmptySelection
        onSelectionChange={(keys) => {
          const [key] = [...(keys as Set<GhostChoice>)]
          if (key) onChoice(key)
        }}
      >
        <DropdownMenuGroup aria-label="Race a ghost">
          <DropdownMenuLabel>Race a ghost on this snippet</DropdownMenuLabel>
          {choices.map((c) => (
            <DropdownMenuItem key={c} id={c} textValue={GHOST_LABELS[c]}>
              <span className="grid gap-0.5">
                <span>{GHOST_LABELS[c]}</span>
                <span className="text-xs text-muted-foreground">{WHAT[c]}</span>
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="font-normal">Kept for every snippet, and in Settings · {shortcut}</DropdownMenuLabel>
      </DropdownMenu>
    </DropdownMenuTrigger>
  )
}
