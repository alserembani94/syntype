import type { LanguageMeta } from '../types'

/** langchain's identity: what the first load knows about it (src/languages/catalog.ts). */
export const meta = {
  id: 'langchain',
  name: 'LangChain',
  category: 'AI & LLM',
  aliases: ['lcel', 'langchain python'],
  basedOn: 'Python',
  extension: 'py',
} satisfies LanguageMeta
