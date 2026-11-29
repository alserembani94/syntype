import type { LanguageMeta } from '../types'

/** langgraph's identity: what the first load knows about it (src/languages/catalog.ts). */
export const meta = {
  id: 'langgraph',
  name: 'LangGraph',
  category: 'AI & LLM',
  aliases: ['langgraph python', 'state graph'],
  basedOn: 'Python',
  extension: 'py',
} satisfies LanguageMeta
