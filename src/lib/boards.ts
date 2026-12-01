/** The game's side of the leaderboards' API (worker/lib/boards.ts). */
import type { Board, BoardReplay, BoardRow, LanguageBoards, ReportBody, ReportReason } from './apiTypes'
import { call, type Reply } from './http'

export type { Board, BoardReplay, BoardRow, LanguageBoards, ReportReason }

const fallback = 'The leaderboard couldn’t be reached.'

/** The answer, or throws with words to show when the board can't be read. */
async function body<T>(reply: Promise<Reply<T>>): Promise<T> {
  const r = await reply
  if (!r.ok) throw new Error(r.error)
  return r.body
}

export const fetchLanguageBoards = (lang: string) => body(call('GET /api/boards', { query: { lang }, fallback }))
export const fetchBoard = (fingerprint: string, aids: string) => body(call('GET /api/boards/:fingerprint', { params: { fingerprint }, query: { aids }, fallback }))
export const fetchMyPlace = (fingerprint: string, aids: string) =>
  body(call('GET /api/boards/:fingerprint/me', { params: { fingerprint }, query: { aids }, fallback })).then((r) => (r.signedIn ? r.row : null))
/** A kept run to replay; `admin` reads any run through the admin API (behind Cloudflare Access). */
export const fetchReplay = (runId: string, admin = false) =>
  body(admin ? call('GET /api/admin/replays/:runId', { params: { runId }, fallback }) : call('GET /api/replays/:runId', { params: { runId }, fallback }))

/** Null once sent, or why it wasn't. */
export async function sendReport(report: ReportBody): Promise<string | null> {
  const r = await call('POST /api/reports', { body: report, fallback: 'The report couldn’t be sent.' })
  return r.ok ? null : r.error
}
