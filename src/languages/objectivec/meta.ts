import type { LanguageMeta } from '../types'

/** objectivec's identity: what the first load knows about it (src/languages/catalog.ts). */
export const meta = {
  id: 'objectivec',
  name: 'Objective-C',
  category: 'Applications',
  aliases: ['objc', 'obj-c', 'objective c'],
  extension: 'm',
} satisfies LanguageMeta
