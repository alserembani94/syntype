import { describe, expect, it } from 'vitest'
import { LANGUAGES } from '.'
import { tokenize } from '../lib/tokenize'
import { composePack as yamlComposePack } from './yaml/completions'

const lang = (id: string) => LANGUAGES.find((l) => l.id === id)!

describe('Dockerfile highlighting (S4)', () => {
  const dockerfile = lang('dockerfile')
  const colours = (code: string) => {
    const classes = tokenize(code, dockerfile.highlight)
    return (word: string) => classes[code.indexOf(word)]
  }

  it('colours instructions as keywords, and a variable’s name in $NAME and ${NAME}', () => {
    const at = colours('FROM golang:${GO_VERSION} AS build\nRUN go build -o $OUT ./cmd')
    expect(at('FROM')).toBe('kw')
    expect(at('AS')).toBe('kw')
    expect(at('RUN')).toBe('kw')
    expect(at('GO_VERSION')).toBe('fn')
    expect(at('OUT')).toBe('fn')
    expect(at('golang')).toBe('')
  })

  it('leaves a variable inside a string or a comment as the string or comment', () => {
    const at = colours('# uses $HOME\nENV PATH="/opt/bin:$PATH"')
    expect(at('HOME')).toBe('com')
    expect(at('PATH"')).toBe('str')
  })

  it('doesn’t colour capitalised words as types (variables are capitals too)', () => {
    expect(colours('ENV NODE_ENV=production')('NODE_ENV')).toBe('')
  })
})

describe('Docker Compose suggestions (S10)', () => {
  it('has its own Compose pack always on, in place of YAML’s, so no key is offered twice', () => {
    const packs = lang('docker-compose').completion?.packs ?? []
    expect(packs).not.toContain(yamlComposePack)
    const compose = packs.filter((p) => p.name === 'Docker Compose')
    expect(compose).toHaveLength(1)
    expect(compose[0].detect).toBeUndefined()
    expect(lang('yaml').completion?.packs).toContain(yamlComposePack)
  })
})
