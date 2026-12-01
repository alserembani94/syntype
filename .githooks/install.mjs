// Points git at .githooks, so the pre-push hook runs. `npm install` runs this as the prepare
// script. Node rather than shell, so it works on Windows too. It does nothing in CI or
// outside a git checkout (Cloudflare's build, an npm pack).
import { execFileSync } from 'node:child_process'

const inCheckout = () => {
  try {
    execFileSync('git', ['rev-parse', '--is-inside-work-tree'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

if (!process.env.CI && inCheckout()) execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { stdio: 'inherit' })
