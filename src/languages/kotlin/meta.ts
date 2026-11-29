import type { LanguageMeta } from '../types'

/** kotlin's identity: what the first load knows about it (src/languages/catalog.ts). */
export const meta = {
  id: 'kotlin',
  name: 'Kotlin',
  category: 'Applications',
  aliases: ['kt', 'kotlin jvm'],
  extension: 'kt',
} satisfies LanguageMeta
