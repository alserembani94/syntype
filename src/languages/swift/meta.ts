import type { LanguageMeta } from '../types'

/** swift's identity: what the first load knows about it (src/languages/catalog.ts). */
export const meta = {
  id: 'swift',
  name: 'Swift',
  category: 'Applications',
  aliases: ['swiftui', 'ios'],
  extension: 'swift',
} satisfies LanguageMeta
