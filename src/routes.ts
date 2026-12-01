/**
 * The app's views, in one table: each one's page (its address and title, from
 * src/seo/site.ts), how to tell an address is it, its place in the header's
 * nav, and, for the views behind the header, its component, loaded on demand
 * so the game's first load carries only what typing needs (CLAUDE.md,
 * Performance). The header, the app's address handling (src/lib/navigate.ts)
 * and its views all read it.
 */
import { lazy } from 'react'
import { ChartColumnIcon, CodeXmlIcon, TrophyIcon, type LucideIcon } from 'lucide-react'
import { CATALOG } from './languages/catalog'
import type { LanguageMeta } from './languages/types'
import { isTypingPath, languageAddress, VIEW_PAGES } from './seo/site'

/** Typing, the personal board (My runs, at /runs), the global leaderboards (/leaderboard) or Settings (/settings). */
export type View = 'type' | 'runs' | 'board' | 'settings'

interface Route {
  /** The page for this view: its address and title. The typing view's is the language's page. */
  page: (language: LanguageMeta) => { path: string; title: string }
  /** Whether an address shows this view. */
  isPath: (pathname: string) => boolean
  /** Its button in the header's Sections nav; Settings has its own icon button instead. */
  nav?: { label: string; Icon: LucideIcon; siteOnly?: boolean }
  /** The view's component, loaded when it's first shown (all but the typing view, which is the app itself). */
  Component?: ReturnType<typeof lazy>
}

const ownPage = <K extends keyof typeof VIEW_PAGES>(id: K) => ({
  page: () => VIEW_PAGES[id],
  isPath: VIEW_PAGES[id].isPath,
})

const loadRuns = () => import('./components/RunsView').then((m) => ({ default: m.RunsView }))
const loadBoard = () => import('./components/LeaderboardView').then((m) => ({ default: m.LeaderboardView }))
const loadSettings = () => import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))

export const ROUTES = {
  type: { page: languageAddress, isPath: (p: string) => isTypingPath(p, CATALOG), nav: { label: 'Type', Icon: CodeXmlIcon } },
  runs: { ...ownPage('runs'), nav: { label: 'My runs', Icon: ChartColumnIcon }, Component: lazy(loadRuns) },
  board: { ...ownPage('board'), nav: { label: 'Leaderboard', Icon: TrophyIcon, siteOnly: true }, Component: lazy(loadBoard) },
  settings: { ...ownPage('settings'), Component: lazy(loadSettings) },
} satisfies Record<View, Route>

const VIEWS = Object.keys(ROUTES) as View[]

/** The header's Sections nav, in order. */
export const NAV = VIEWS.flatMap((view) => {
  const { nav } = ROUTES[view] as Route
  return nav ? [{ view, ...nav }] : []
})

/** The view an address shows; anything else on the site is the typing view. */
export const viewOfPath = (pathname: string): View => VIEWS.find((v) => v !== 'type' && ROUTES[v].isPath(pathname)) ?? 'type'
