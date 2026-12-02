/**
 * Settings (/settings): how the game looks and what it keeps. A live preview
 * of the editor (the snippet you're on, part typed), then the theme, the code
 * font and its size, the editor's smooth caret and Syncat, and the run history
 * on this device. Every change applies at once and is saved on this device.
 * The theme picker on the main page stays for quick switching (Ctrl/⌘+K T).
 */
import { useEffect, useId, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Choice } from '@/components/composites/choices'
import { GHOST_CHOICES, GHOST_LABELS, type GhostChoice } from '../lib/ghostChoice'
import { shortcutText } from '../lib/shortcuts'
import { LabelledSwitch } from '@/components/composites/labelled'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Field, FieldContent, FieldLabel } from '@/components/ui/field'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { CodeView } from './CodeView'
import { DeviceData } from './DeviceData'
import { Swatch } from './ThemeSwatch'
import { ViewHead, ViewTitle } from './ViewParts'
import { createRun, typeChar } from '../lib/engine'
import { tokenize } from '../lib/tokenize'
import { CODE_FONTS, CODE_SIZES, fontFamily, registerFont, type CodeSize } from '../lib/fonts'
import type { History } from '../lib/history'
import type { HighlightRules } from '../languages/types'
import { THEME_SECTIONS, THEMES } from '../themes'

interface Props {
  /** The snippet on the typing screen, for the preview. */
  sample: {
    name: string
    code: string
    language: string
    highlight: HighlightRules
  }
  themeId: string
  onTheme: (id: string) => void
  codeFont: string
  onCodeFont: (id: string) => void
  codeSize: CodeSize
  onCodeSize: (size: CodeSize) => void
  smoothCaret: boolean
  onSmoothCaret: (on: boolean) => void
  cat: boolean
  onCat: (on: boolean) => void
  /** The ghost to race (docs/rounds/2026-12-02-ghost.md, S12); the leader only where there's a leaderboard. */
  ghost: GhostChoice
  onGhost: (c: GhostChoice) => void
  online: boolean
  history: Promise<History | null>
}

const SIZES = CODE_SIZES.map((s) => ({ id: s.id, label: s.label }))

/** One section: a heading, a line on what it does, and its controls. */
function Group({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <div className="grid gap-0.5">
        <h3 id={id} className="m-0 font-display text-lg font-bold tracking-tight">
          {title}
        </h3>
        <p className="m-0 text-sm text-muted-foreground">{note}</p>
      </div>
      {children}
    </section>
  )
}

/** A choice drawn as a card: the radio, its name, and what's beside it. */
function Option({ group, value, label, children, labelStyle }: { group: string; value: string; label: string; children?: ReactNode; labelStyle?: React.CSSProperties }) {
  const id = `${group}-${value}`
  return (
    <FieldLabel htmlFor={id}>
      <Field orientation="horizontal" className="items-center">
        <RadioGroupItem value={value} id={id} aria-labelledby={`${id}-name`} />
        <FieldContent className="flex-row flex-wrap items-center gap-x-3 gap-y-1">
          <span id={`${id}-name`} className="font-medium" style={labelStyle}>
            {label}
          </span>
          {children}
        </FieldContent>
      </Field>
    </FieldLabel>
  )
}

const WIDE = '(min-width: 64rem)'
const subscribeWide = (onChange: () => void) => {
  const q = matchMedia(WIDE)
  q.addEventListener('change', onChange)
  return () => q.removeEventListener('change', onChange)
}
/** Desktop (1024 px and wider): the preview sits beside the settings. */
const useWide = () =>
  useSyncExternalStore(
    subscribeWide,
    () => matchMedia(WIDE).matches,
    () => false,
  )

/**
 * The editor as it looks with these settings: a window of the current snippet, about a third
 * typed. Beside the settings on desktop, its first 8 lines; above them on smaller screens, pinned
 * as you scroll, 3 lines from the first comment (so the comment style shows), or from the start.
 */
function Preview({ sample, smoothCaret }: { sample: Props['sample']; smoothCaret: boolean }) {
  const wide = useWide()
  const count = wide ? 8 : 3
  const { code, first } = useMemo(() => {
    const lines = sample.code.split('\n')
    let from = 0
    if (!wide) {
      const kinds = tokenize(sample.code, sample.highlight)
      const at = kinds.findIndex((k) => k === 'com')
      if (at >= 0) from = Math.max(0, sample.code.slice(0, at).split('\n').length - 2)
    }
    return {
      code: lines.slice(from, from + count).join('\n'),
      first: from + 1,
    }
  }, [sample.code, sample.highlight, wide, count])
  const run = useMemo(() => {
    let r = createRun(code, { autoIndent: true, autoClose: false })
    const until = Math.floor(code.length / 3)
    while (r.pos < until) r = typeChar(r, r.chars[r.pos])
    return r
  }, [code])
  return (
    <section className="pane preview" aria-label="Preview" style={{ '--preview-lines': count } as React.CSSProperties}>
      <div className="tabbar">
        <div className="tab">
          <span className="dot" />
          <span>{sample.name}</span>
        </div>
        <span className="lang">{sample.language}</span>
      </div>
      <CodeView code={code} highlight={sample.highlight} run={run} typing={false} smoothCaret={smoothCaret} firstLine={first} />
    </section>
  )
}

export function SettingsView(p: Props) {
  const ids = useId()
  // Each font's name is shown in that font: Google's fonts cut down to the names' letters, ours as they are.
  useEffect(() => {
    const google = CODE_FONTS.filter((f) => f.google)
    const text = [...new Set(CODE_FONTS.map((f) => f.name).join(''))].join('')
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = `https://fonts.googleapis.com/css2?${google.map((f) => `family=${f.google}`).join('&')}&text=${encodeURIComponent(text)}&display=swap`
    document.head.append(link)
    for (const f of CODE_FONTS) if (f.faces) registerFont(f)
    return () => link.remove()
  }, [])
  const [store, setStore] = useState<History | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    // history resolves to null where the browser keeps nothing; it doesn't reject.
    void p.history.then((h) => live && setStore(h))
    return () => {
      live = false
    }
  }, [p.history])

  return (
    <section className="grid gap-6 pb-12" aria-labelledby={`${ids}-title`}>
      <ViewHead>
        <ViewTitle id={`${ids}-title`}>Settings</ViewTitle>
        <p className="m-0 text-sm text-muted-foreground">Saved on this device. Changes show in the preview at once.</p>
      </ViewHead>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_23.75rem]">
        {/* Pinned while the settings scroll under it: at the top on smaller screens, beside them on desktop. */}
        <div className="sticky top-0 z-10 -mx-1 border-b border-border bg-background px-1 pt-1 pb-3 lg:col-start-2 lg:row-start-1 lg:top-4 lg:border-0 lg:p-0">
          <Preview sample={p.sample} smoothCaret={p.smoothCaret} />
        </div>
        <div className="grid min-w-0 gap-8 lg:col-start-1 lg:row-start-1">
          <Group title="Theme" note="The colours of the whole app. The theme button in the header switches it quickly too.">
            <RadioGroup aria-label="Theme" value={p.themeId} onChange={p.onTheme} className="gap-5">
              {THEME_SECTIONS.map((section) => (
                <div key={section} className="grid gap-2">
                  <p className="m-0 text-xs font-medium tracking-wider text-muted-foreground uppercase" aria-hidden="true">
                    {section}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {THEMES.filter((t) => t.section === section).map((t) => (
                      <Option key={t.id} group={`${ids}-theme`} value={t.id} label={t.name}>
                        {t.wcag === 'AA' && (
                          <>
                            <Badge variant="outline" aria-hidden="true" className="h-4 rounded-sm px-1 font-mono text-2xs text-foreground">
                              WCAG AA
                            </Badge>
                            <span className="sr-only">, meets WCAG AA contrast</span>
                          </>
                        )}
                        <span className="ml-auto flex gap-1.5">
                          {(t.swatches ?? [t.id]).map((id) => (
                            <Swatch key={id} themeId={id} />
                          ))}
                        </span>
                      </Option>
                    ))}
                  </div>
                </div>
              ))}
            </RadioGroup>
          </Group>

          <Group title="Code font" note="The font of the code you type. Only the one you choose is downloaded. Your score doesn’t change with it.">
            <RadioGroup aria-label="Code font" value={p.codeFont} onChange={p.onCodeFont} className="grid gap-2 sm:grid-cols-2">
              {CODE_FONTS.map((f) => (
                <Option key={f.id} group={`${ids}-font`} value={f.id} label={f.name} labelStyle={{ fontFamily: fontFamily(f) }} />
              ))}
            </RadioGroup>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="font-medium" aria-hidden="true">
                Size
              </span>
              <Choice label="Code size" options={SIZES} value={p.codeSize} onChange={p.onCodeSize} outline />
            </div>
          </Group>

          <Group title="Editor" note="How the editor moves.">
            <Card className="grid gap-4 p-4">
              <div className="grid gap-1">
                <LabelledSwitch label="Smooth caret" className="font-medium" isSelected={p.smoothCaret} onChange={p.onSmoothCaret} aria-describedby={`${ids}-caret`} />
                <p id={`${ids}-caret`} className="m-0 text-xs text-muted-foreground">
                  Glides between letters, with a trail when a suggestion fills in a word.
                </p>
              </div>
              <div className="grid gap-1">
                <LabelledSwitch label="Syncat" className="font-medium" isSelected={p.cat} onChange={p.onCat} aria-describedby={`${ids}-cat`} />
                <p id={`${ids}-cat`} className="m-0 text-xs text-muted-foreground">
                  A small cat on the status bar. It naps while you type.
                </p>
              </div>
            </Card>
          </Group>

          <Group title="Ghost" note="Race a past run while you type. Its caret moves at that run’s pace, and the status bar says how far ahead or behind you are.">
            <Card className="grid gap-3 p-4">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="font-medium" aria-hidden="true">
                  Race
                </span>
                <Choice
                  label="Ghost to race"
                  options={GHOST_CHOICES.filter((c) => p.online || c !== 'leader').map((c) => ({ id: c, label: GHOST_LABELS[c].toLowerCase() }))}
                  value={!p.online && p.ghost === 'leader' ? 'best' : p.ghost}
                  onChange={p.onGhost}
                  outline
                />
              </div>
              <p className="m-0 text-xs text-muted-foreground">
                <b className="font-medium text-foreground">Your best</b> is your fastest run on the snippet with the same typing aids, kept on this device, so it works offline once
                you’ve finished the snippet.
                {p.online && (
                  <>
                    {' '}
                    <b className="font-medium text-foreground">The leader</b> is #1 on the leaderboard for the snippet and your typing aids; without one, you race your best
                    instead, and the status bar says so.
                  </>
                )}{' '}
                Also on the status bar before a run, or {shortcutText('ghost')}.
              </p>
            </Card>
          </Group>

          <Group title="Data on this device" note="Your runs, replays and bests live in this browser. Runs you send to the leaderboard are kept there too.">
            {store ? <DeviceData store={store} /> : <p className="m-0 text-sm text-muted-foreground">{store === null ? 'This browser can’t store run history.' : 'Loading…'}</p>}
          </Group>
        </div>
      </div>
    </section>
  )
}
