/**
 * When each language was added: the date of the commit that first added its
 * snippets file, following renames. The languages page shows it
 * (scripts/build-languages.mjs). Needs the full git history; null for a language
 * that isn't committed yet.
 */
import { execFileSync } from 'node:child_process'

/** The added date as YYYY-MM-DD, or null. */
export function addedDate(id) {
  const out = execFileSync(
    'git',
    ['log', '--follow', '--diff-filter=A', '--format=%as', '--', `src/languages/${id}/snippets.txt`],
    { encoding: 'utf8' },
  ).trim()
  // Newest first: the last line is the commit that first added the file.
  return out ? out.split('\n').pop() : null
}

/** "25 Nov 2026". */
export const formatDate = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
