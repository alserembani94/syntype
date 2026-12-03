import type { LanguageMeta } from '../types'

/** dockerfile's identity: what the first load knows about it (src/languages/catalog.ts). */
export const meta = {
  id: 'dockerfile',
  name: 'Dockerfile',
  category: 'Data & config',
  aliases: ['docker', 'containerfile'],
  extension: 'dockerfile',
} satisfies LanguageMeta
