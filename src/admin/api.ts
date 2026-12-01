/** The admin page's calls to /api/admin (worker/lib/moderation.ts has the other side). */
import type { AdminAction, AdminPlayer, Entry, PlayerAction, RecheckFinding, RecheckPage, ReportGroup, RunInfo } from '../lib/apiTypes'

import { call, type Reply } from '../lib/http'

export type { AdminAction, AdminPlayer, Entry, PlayerAction, RecheckFinding, RecheckPage, RunInfo, ReportGroup }

/** A failed call, in words for the admin, with its HTTP status (0: the server couldn't be reached). */
export class AdminError extends Error {
  readonly status: number
  constructor(text: string, status: number) {
    super(text)
    this.status = status
  }
}

/** The answer, or throws with words for the admin. */
async function body<T>(reply: Promise<Reply<T>>): Promise<T> {
  const r = await reply
  if (r.ok) return r.body
  // Access's login page (an expired Access session) instead of our JSON; a 5xx that isn't JSON (Cloudflare's own error page) is the server's.
  if (r.status !== 0 && r.status < 500 && !r.body) throw new AdminError('Your Cloudflare Access session has ended. Reload the page to sign in again.', r.status)
  throw new AdminError(r.body?.error ?? (r.status ? `Request failed (${r.status})` : r.error), r.status)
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
/** One page of a re-check of every kept run (worker/lib/recheck.ts), under the id the admin page chose: the first without `cursor`, then the last page's `next`. */
export const recheckPage = (page: { cursor: string | null; recheck: string; limit?: number; skip?: boolean }) => body(call('POST /api/admin/recheck', { body: page }))
