/**
 * The player's saved settings, in one registry: each one's localStorage key
 * (`syntype:<key>`, read raw by index.html's boot script for the theme and the
 * code font, so the names never change), its default, what counts as a valid
 * value, and how a value saved by an older version is carried over.
 *
 * Read with `readSetting`, change with `writeSetting`, or follow one in a
 * component with `useSetting(key)`. Values are read from storage once and kept
 * here, so a component re-renders only when its own setting changes.
 */
import { useCallback, useSyncExternalStore } from 'react'
import { isSnippetLength, type SnippetLength } from '../languages/types'
import type { CodeSize } from './fonts'
import { GHOST_CHOICES, type GhostChoice } from './ghostChoice'
import { load, save } from './storage'

/** Personal bests keyed by "languageId:length", plus a suffix for each assist that was on. */
type Bests = Record<string, number>

interface Setting<T> {
  default: T
  /** The saved value if it's valid (upgraded from an older format where needed), else undefined. */
  parse: (saved: unknown) => T | undefined
  /** An older key the setting was saved under, read once when this key has nothing. */
  legacyKey?: string
}

const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined)
const string = (v: unknown) => (typeof v === 'string' ? v : undefined)
const CODE_SIZE_IDS: readonly CodeSize[] = ['small', 'medium', 'large']

/**
 * Bests saved before the rename used ":intellisense" in their keys. Bests for
 * the old "any" length mixed snippet lengths, so they're dropped.
 */
const migrateBests = (bests: Bests): Bests =>
  Object.fromEntries(
    Object.entries(bests)
      .filter(([k, v]) => k.split(':')[1] !== 'any' && typeof v === 'number')
      .map(([k, v]) => [k.replace(/:intellisense$/, ':autocomplete'), v]),
  )

const define = <T>(s: Setting<T>) => s

const SETTINGS = {
  /** The language last played (a language page's address wins over it, src/lib/address.ts). */
  language: define<string>({ default: '', parse: string }),
  /** The snippet length; the removed "any" (or anything unknown) opens as medium. */
  length: define<SnippetLength>({ default: 'medium', parse: (v) => (isSnippetLength(v) ? v : undefined) }),
  autoIndent: define({ default: true, parse: bool }),
  autoClose: define({ default: true, parse: bool }),
  /** Saved as "intellisense" before the feature was renamed. */
  autocomplete: define({ default: true, parse: bool, legacyKey: 'intellisense' }),
  /** A caret that glides between letters (Settings). */
  smoothCaret: define({ default: true, parse: bool }),
  /** The status-bar cat (Settings). */
  cat: define({ default: true, parse: bool }),
  /** The ghost to race (docs/rounds/2026-12-02-ghost.md): off by default. */
  ghost: define<GhostChoice>({ default: 'off', parse: (v) => (GHOST_CHOICES.includes(v as GhostChoice) ? (v as GhostChoice) : undefined) }),
  /** The code font's id (src/lib/fonts.ts checks it's a known font). */
  codeFont: define<string>({ default: 'jetbrains-mono', parse: string }),
  codeSize: define<CodeSize>({ default: 'medium', parse: (v) => (CODE_SIZE_IDS.includes(v as CodeSize) ? (v as CodeSize) : undefined) }),
  /**
   * Personal bests, only where the browser can't keep run history (openHistory
   * resolves null): run history is their source everywhere else (src/lib/bests.ts).
   */
  bests: define<Bests>({
    default: {},
    parse: (v) => (v && typeof v === 'object' && !Array.isArray(v) ? migrateBests(v as Bests) : undefined),
  }),
}

type Settings = typeof SETTINGS
type SettingKey = keyof Settings
type SettingValue<K extends SettingKey> = Settings[K]['default']

const cache = new Map<SettingKey, unknown>()
const listeners = new Map<SettingKey, Set<() => void>>()

/** A setting's value: saved, carried over from its older key, or its default. */
export function readSetting<K extends SettingKey>(key: K): SettingValue<K> {
  if (cache.has(key)) return cache.get(key) as SettingValue<K>
  const s: Setting<SettingValue<K>> = SETTINGS[key]
  let value = s.parse(load<unknown>(key, undefined))
  if (value === undefined && s.legacyKey) value = s.parse(load<unknown>(s.legacyKey, undefined))
  const result = value ?? s.default
  cache.set(key, result)
  return result
}

/** Saves a setting and tells everyone following it. */
export function writeSetting<K extends SettingKey>(key: K, value: SettingValue<K>) {
  if (cache.get(key) === value) return
  cache.set(key, value)
  save(key, value)
  listeners.get(key)?.forEach((l) => l())
}

function subscribe(key: SettingKey, listener: () => void) {
  const set = listeners.get(key) ?? new Set()
  listeners.set(key, set)
  set.add(listener)
  return () => {
    set.delete(listener)
  }
}

/** A setting and its setter, re-rendering when it changes (here or anywhere else in the app). */
export function useSetting<K extends SettingKey>(key: K): [SettingValue<K>, (value: SettingValue<K>) => void] {
  const value = useSyncExternalStore(
    useCallback((l: () => void) => subscribe(key, l), [key]),
    () => readSetting(key),
  )
  const set = useCallback((v: SettingValue<K>) => writeSetting(key, v), [key])
  return [value, set]
}
