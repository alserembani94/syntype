/** The admin page's calls to /api/admin (worker/lib/moderation.ts has the other side). */
import type { AdminAction, AdminPlayer, Entry, PlayerAction, RecheckFinding, ReportGroup, RunInfo } from '../lib/apiTypes'

import { call, type Reply } from '../lib/http'

export type { AdminAction, AdminPlayer, Entry, PlayerAction, RecheckFinding, RunInfo, ReportGroup }

/** The answer, or throws with words for the admin. */
async function body<T>(reply: Promise<Reply<T>>): Promise<T> {
  const r = await reply
  if (r.ok) return r.body
  // Access's login page (an expired Access session) instead of our JSON.
  if (r.status !== 0 && !r.body) throw new Error('Your Cloudflare Access session has ended. Reload the page to sign in again.')
  throw new Error(r.body?.error ?? (r.status ? `Request failed (${r.status})` : r.error))
}

export const whoAmI = () => body(call('GET /api/admin/me'))
export const findPlayers = (q: string) => body(call('GET /api/admin/players', { query: { q } })).then((r) => r.players)
export const actOnPlayer = (id: string, action: PlayerAction, data: { name?: string } = {}) =>
  body(call('POST /api/admin/players/:id/:action', { params: { id, action }, body: data })).then((r) => r.player)
export const reportQueue = (status: 'open' | 'closed') => body(call('GET /api/admin/reports', { query: { status } })).then((r) => r.groups)
export const closeReports = (player: string, run: string | null, status: 'resolved' | 'dismissed') => body(call('POST /api/admin/reports/close', { body: { player, run, status } }))
export const actionLog = (before?: string) => body(call('GET /api/admin/actions', { query: { before } })).then((r) => r.actions)
/** Takes one of a player's runs off the boards (the player id lets the server find it without scanning every score). */
export const removeRun = (runId: string, playerId: string) => body(call('POST /api/admin/runs/:runId/remove', { params: { runId }, body: { player: playerId } }))
export const playerRuns = (id: string) => body(call('GET /api/admin/players/:id/runs', { params: { id } })).then((r) => r.entries)
/** One page of a re-check of every kept run (worker/lib/recheck.ts): the first without `cursor` or `recheck`, then the last page's `next` and `recheck`. */
export const recheckPage = (page: { cursor: string | null; limit: number; recheck: string | null }) => body(call('POST /api/admin/recheck', { body: page }))
