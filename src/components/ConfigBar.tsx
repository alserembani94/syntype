/**
 * The run's settings: length (one choice) and the typing aids (any). Each is
 * a toggle group, one Tab stop with ← → inside (the toolbar pattern, design
 * system step 10). src/lib/keyTarget.ts keeps the app's key handler from
 * taking those arrows; letters typed here still go to the editor.
 */
import { Choice, Toggles } from '@/components/composites/choices'
import { LENGTHS as SNIPPET_LENGTHS, type SnippetLength } from '../languages/types'
import { AIDS } from '../lib/aids'
import type { TypingAids } from '../lib/runcore'

// No "any": every run belongs to one length, so speeds are only compared like for like.
const LENGTHS = SNIPPET_LENGTHS.map((l) => ({ id: l, label: l }))

const AID_OPTIONS = AIDS.map((a) => ({ id: a.id, label: a.name, tip: a.tip }))

interface Props {
  length: SnippetLength
  aids: TypingAids
  onLength: (l: SnippetLength) => void
  onToggleAid: (id: keyof TypingAids) => void
}

export function ConfigBar({ length, aids, onLength, onToggleAid }: Props) {
  return (
    // On phones, language and new snippet share the first line and these take the second.
    <div className="flex flex-wrap items-center gap-2 max-sm:order-2 max-sm:w-full">
      <Choice label="Length" options={LENGTHS} value={length} onChange={onLength} />
      <Toggles label="Typing aids" options={AID_OPTIONS} on={aids} onToggle={onToggleAid} />
    </div>
  )
}
