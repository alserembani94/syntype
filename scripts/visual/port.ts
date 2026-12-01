/**
 * Finding a free port for the local Worker (server.ts), so visual checks in
 * several worktrees at once don't need VISUAL_PORT set by hand.
 */
import { createServer } from 'node:net'

/** The loopback addresses `localhost` may mean: wrangler dev and the browser use either. */
const HOSTS = ['127.0.0.1', '::1']

/** Whether nothing listens on `port` on either loopback address. */
export async function isFree(port: number): Promise<boolean> {
  for (const host of HOSTS) {
    const free = await new Promise<boolean>((resolve) => {
      const server = createServer()
      server.unref()
      server.once('error', (e: NodeJS.ErrnoException) =>
        // No IPv6 on this machine: nothing can be listening there either.
        resolve(e.code === 'EADDRNOTAVAIL' || e.code === 'EAFNOSUPPORT'),
      )
      server.listen({ port, host, exclusive: true }, () => server.close(() => resolve(true)))
    })
    if (!free) return false
  }
  return true
}

/** How many ports past the first freePort tries before giving up. */
const SPAN = 100

/** The first free port from `from` up. */
export async function freePort(from: number, free: (port: number) => Promise<boolean> = isFree): Promise<number> {
  for (let port = from; port <= Math.min(from + SPAN, 65535); port++) if (await free(port)) return port
  throw new Error(`No free port from ${from} to ${from + SPAN}; set VISUAL_PORT to one.`)
}
