import type { LanguageMeta } from '../types'

/** docker-compose's identity: what the first load knows about it (src/languages/catalog.ts). */
export const meta = {
  id: 'docker-compose',
  name: 'Docker Compose',
  category: 'Data & config',
  aliases: ['compose'],
  basedOn: 'YAML',
  extension: 'yaml',
} satisfies LanguageMeta
