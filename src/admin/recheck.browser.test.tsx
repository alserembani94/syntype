/**
 * The admin page's Re-check tab (Admin.tsx, useRecheck) against a simulated
 * POST /api/admin/recheck: it walks every page with one re-check id, keeps
 * focus and its results, announces only the start and the end, retries a lost
 * answer as it was, halves the page only on a server failure, passes over a
 * log that fails alone, and stops on anything else with its message.
 */
import { afterEach, describe, expect, test, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { Toaster } from '@/components/composites/toast'
import { mount } from '@/test/mount'
import { wcagViolations } from '@/test/axe'
import { Admin } from './Admin'
import type { RecheckFinding, RecheckPage } from '../lib/apiTypes'

type Answer = { status: number; body?: unknown } | 'offline' | Promise<{ status: number; body?: unknown }>

const finding = (runId: string, over: Partial<RecheckFinding> = {}): RecheckFinding => ({
  runId,
  player: { id: `player-${runId}`, name: `Player ${runId}` },
  language: 'python',
  snippet: 'stack.py',
  wpm: 120,
  finishedAt: '2026-11-20T10:00:00.000Z',
  reason: 'too-fast',
  why: 'Some of the typing is faster than a person can type.',
  hasLog: true,
  rules: 'log',
  ...over,
})
const answer = (p: Partial<RecheckPage>) => ({ status: 200, body: { ok: true, recheck: 'set-by-test', checked: 1, failed: [], unchecked: [], next: null, total: null, ...p } })
const serverError = { status: 503 }

/** The API as the admin page sees it; the re-check's answers in order. Returns the bodies it was sent. */
function server(answers: Answer[]) {
  const asked: { cursor?: string | null; recheck?: string; limit?: number; skip?: boolean }[] = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input)
    if (url.endsWith('/api/admin/me')) return Response.json({ email: 'owner@example.com' })
    if (url.includes('/api/admin/reports')) return Response.json({ groups: [] })
    if (url.includes('/api/admin/actions')) return Response.json({ actions: [] })
    if (url.endsWith('/api/admin/recheck')) {
      asked.push(JSON.parse(String(init?.body)) as (typeof asked)[number])
      const a = await answers.shift()
      if (!a || a === 'offline') throw new TypeError('Failed to fetch')
      // Without a body: not JSON, as Cloudflare's own error pages (a CPU limit's 503) or Access's login page.
      return a.body === undefined ? new Response('error code: 1102', { status: a.status, headers: { 'Content-Type': 'text/html' } }) : Response.json(a.body, { status: a.status })
    }
    return new Response('Not found', { status: 404 })
  })
  return asked
}

/** A promise the test resolves when it's ready. */
function gate<T>() {
  let open!: (v: T) => void
  const promise = new Promise<T>((r) => (open = r))
  return { promise, open }
}

async function openRecheck() {
  history.replaceState(null, '', '#recheck')
  await mount(
    <Toaster>
      <Admin />
    </Toaster>,
  )
  const button = page.getByRole('button', { name: /^Re-check(ing…| kept runs)$/ })
  await expect.element(button).toBeVisible()
  return button
}
const finished = () => page.getByText(/^Done: \d+ runs\./)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

describe('Re-check', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    history.replaceState(null, '', location.pathname)
  })

  test('walks every page with its own id, keeps focus on the button, announces the start and the end, and passes axe', async () => {
    const hold = gate<{ status: number; body?: unknown }>()
    const asked = server([hold.promise, answer({ failed: [finding('r2', { rules: 'today', reason: 'result-mismatch', why: 'The result doesn’t match the keystrokes.' })] })])
    const button = await openRecheck()
    await userEvent.click(button)
    await expect.element(page.getByRole('status').filter({ hasText: 'Re-check started.' })).toBeInTheDocument()
    hold.open(answer({ next: 'a'.repeat(64) + ':r0', total: 3, failed: [finding('r1')], checked: 2 }))
    await expect.element(finished()).toBeVisible()
    await expect.element(page.getByRole('status').filter({ hasText: /^Done: 3 runs\. 2 failed, 0 couldn’t be re-checked\.$/ })).toBeInTheDocument()
    // Focus stayed on the button through the run.
    expect(document.activeElement).toBe(button.element())
    await expect.element(button).toHaveAccessibleName('Re-check kept runs')
    // The id is the page's own, on every page; the page size only after a failure.
    expect(asked[0]).toEqual({ cursor: null, recheck: expect.stringMatching(UUID) })
    expect(asked[1]).toEqual({ cursor: 'a'.repeat(64) + ':r0', recheck: asked[0].recheck })
    // Both failures listed; the one replayed without its own rules says so.
    await expect.element(page.getByText('Player r1')).toBeVisible()
    await expect.element(page.getByText(/Rules not kept with the log: replayed with today’s/)).toBeVisible()
    // The pointer moved away: a hovered primary button is its own colour pair (bg-primary/80), not this page's.
    await userEvent.unhover(button)
    expect(await wcagViolations()).toEqual([])
  })

  test('asks again for a lost answer as it was, and for half as many runs after a server failure', async () => {
    const asked = server(['offline', serverError, answer({ next: null })])
    await userEvent.click(await openRecheck())
    await expect.element(finished()).toBeVisible()
    expect(asked.map((a) => a.limit)).toEqual([undefined, undefined, 6])
    expect(new Set(asked.map((a) => a.recheck)).size).toBe(1)
    expect(asked.every((a) => a.cursor === null)).toBe(true)
  })

  test('passes over a run that fails even alone, then grows the page again', async () => {
    const asked = server([
      serverError,
      serverError,
      serverError,
      serverError,
      serverError,
      answer({ next: 'b'.repeat(64) + ':r9', unchecked: [finding('r9', { reason: 'too-costly', why: 'Passed over.', rules: null })] }),
      answer({}),
    ])
    await userEvent.click(await openRecheck())
    await expect.element(finished()).toBeVisible()
    expect(asked.map((a) => [a.limit, a.skip])).toEqual([
      [undefined, undefined],
      [6, undefined],
      [3, undefined],
      [2, undefined],
      [1, undefined],
      [undefined, true],
      [2, undefined],
    ])
  })

  test('stops on a refusal with its message: an ended Access session only below 500', async () => {
    server([{ status: 403 }])
    await userEvent.click(await openRecheck())
    await expect.element(page.getByRole('alert').filter({ hasText: /Cloudflare Access session has ended/ })).toBeVisible()

    server(Array.from({ length: 6 }, () => serverError))
    await userEvent.click(await openRecheck())
    const stopped = page.getByRole('alert').filter({ hasText: /The re-check stopped/ })
    await expect.element(stopped).toBeVisible()
    expect(stopped.element().textContent).toMatch(/Request failed \(503\)/)
    expect(stopped.element().textContent).not.toMatch(/Access/)
  })

  test('stops after a few lost answers in a row', async () => {
    server(['offline', 'offline', 'offline'])
    await userEvent.click(await openRecheck())
    await expect.element(page.getByRole('alert').filter({ hasText: /The re-check stopped/ })).toBeVisible()
  })

  test('keeps going, and keeps its results, while another tab shows', async () => {
    const hold = gate<{ status: number; body?: unknown }>()
    server([answer({ next: 'd'.repeat(64) + ':r1', failed: [finding('r1')] }), hold.promise])
    await userEvent.click(await openRecheck())
    await expect.element(page.getByText('Player r1')).toBeVisible()
    await userEvent.click(page.getByRole('tab', { name: 'Activity' }))
    hold.open(answer({ failed: [finding('r2')] }))
    await userEvent.click(page.getByRole('tab', { name: 'Re-check' }))
    await expect.element(finished()).toBeVisible()
    await expect.element(page.getByText('Player r1')).toBeVisible()
    await expect.element(page.getByText('Player r2')).toBeVisible()
  })
})
