import type { Language } from '../types'
import { meta } from './meta'
import { parseSnippets } from '../snippets'
import { packs } from './completions'
import raw from './snippets.txt?raw'

/** Dockerfile instructions, and the `AS` of a named stage. */
const KEYWORDS = 'FROM AS RUN CMD ENTRYPOINT COPY ADD WORKDIR ENV ARG EXPOSE USER VOLUME LABEL HEALTHCHECK SHELL STOPSIGNAL ONBUILD NONE'

export const dockerfile: Language = {
  ...meta,
  blurb: 'multi-stage builds, cache mounts, slim and distroless images, health checks',
  autoCloseSource: 'VS Code, `extensions/docker/language-configuration.json`',
  // RUN chains continue with "\" and indent 4 spaces, as Docker's own documentation does.
  indentSize: 4,
  highlight: {
    keywords: KEYWORDS.split(' '),
    // Instructions are capitals, and so are most variables: capitals don't mean "type" here.
    capitalizedTypes: false,
    lineComments: ['#'],
    strings: ['"', "'"],
    // Variables: the name in $NAME and ${NAME}.
    keyPattern: /\$\{?([A-Za-z_][A-Za-z0-9_]*)/gm,
  },
  // From VS Code's Dockerfile language configuration (extensions/docker/language-configuration.json):
  // brackets and both quotes, with no notIn exceptions.
  autoClosingPairs: [
    { open: '{', close: '}' },
    { open: '[', close: ']' },
    { open: '(', close: ')' },
    { open: '"', close: '"' },
    { open: "'", close: "'" },
  ],
  // VS Code offers words from the file; the pack adds the instructions' flags and
  // settings. A Dockerfile has no member access, so nothing opens member lists.
  completion: {
    wordChar: /\w/,
    memberTriggers: [],
    packs,
  },
  snippets: parseSnippets(raw),
}
