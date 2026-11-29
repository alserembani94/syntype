// /home/user/syntype/src/zz-probe-<your-agent-name>.test.ts  (delete when done)
import { it } from 'vitest'
import { LANGUAGES } from './languages'
import { buildSuggestConfig } from './lib/suggest'
import { enterAccepts, init, reducer, type TestState } from './lib/typing'
it('probe', () => {
  const ids = ['javascript', 'typescript', 'playwright']
  const out: string[] = []
  for (const lang of LANGUAGES.filter((l) => ids.includes(l.id))) for (const sn of lang.snippets) {
    let s: TestState = init(sn, { autoIndent: true, autoClose: true, suggest: buildSuggestConfig(sn.code, lang, false)! }, 0)
    let now = 1
    for (let guard = 0; s.phase !== 'done' && guard < 20000; guard++) {
      const ch = s.run.chars[s.run.pos]
      if (s.run.states[s.run.pos] === 'pending' && ch === '\n') { if (s.suggest) s = reducer(s, { type: 'dismiss' }); s = reducer(s, { type: 'key', ch: '\n', now: now++ }); continue }
      if (ch === '\n' && s.suggest && enterAccepts(s)) {
        const line = s.run.chars.slice(0, s.run.pos).join('').split('\n').pop()!.trim()
        out.push(`${lang.id} ${sn.name}: ${line} -> ${s.suggest.items[s.suggest.selected].label}`)
        s = reducer(s, { type: 'dismiss' })
      }
      s = reducer(s, { type: 'key', ch, now: now++ })
    }
  }
  console.log(out.join('\n') || 'none')
}, 300000)
