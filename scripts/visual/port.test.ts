import { createServer, type Server } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { freePort, isFree } from './port'

const open: Server[] = []
/** Listens on a port the system picks, on 127.0.0.1, and returns it. */
const occupy = () =>
  new Promise<number>((resolve) => {
    const server = createServer()
    open.push(server)
    server.listen({ port: 0, host: '127.0.0.1' }, () => resolve((server.address() as { port: number }).port))
  })

afterEach(async () => {
  await Promise.all(open.splice(0).map((s) => new Promise((r) => s.close(r))))
})

describe('isFree', () => {
  it('sees a port something listens on as taken', async () => {
    expect(await isFree(await occupy())).toBe(false)
  })

  it('sees a port as free once its listener has closed', async () => {
    const port = await occupy()
    await new Promise((r) => open.pop()!.close(r))
    expect(await isFree(port)).toBe(true)
  })
})

describe('freePort', () => {
  it('starts at the first port and takes it when free', async () => {
    expect(await freePort(8787, async () => true)).toBe(8787)
  })

  it('skips taken ports', async () => {
    const taken = new Set([8787, 8788, 8790])
    expect(await freePort(8787, async (p) => !taken.has(p))).toBe(8789)
  })

  it('passes over a port in real use', async () => {
    const port = await occupy()
    expect(await freePort(port)).toBeGreaterThan(port)
  })

  it('gives up, naming VISUAL_PORT, when nothing is free', async () => {
    await expect(freePort(8787, async () => false)).rejects.toThrow(/VISUAL_PORT/)
  })
})
