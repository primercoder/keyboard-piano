import { decodeScore } from './scoreFormat'
import bundle from './generated/library.json'

export const bundledFiles = Object.values(bundle.files)
const order = ['elise', 'summer-local', 'moonlight-1', 'moonlight-2', 'moonlight-3']
function rank(id: string) {
  const i = order.indexOf(id)
  return i >= 0 ? i : order.length + Number(id === 'birthday')
}
const entries = bundledFiles.map(decodeScore).sort((a, b) => rank(a.id) - rank(b.id))
export const builtins = new Map(entries.map(({ id, piece }) => [id, piece]))
export const songs = Array.from(builtins.values())

// Old official files may still be present after an app update. Never rewrite
// them or hide a user's own arrangement just because its ID matches.
export async function isSuperseded(id: string, raw: string) {
  const previous = entries.find((entry) => entry.id === id)?.supersedes
  if (!previous?.length || !crypto.subtle) return false
  const bytes = new TextEncoder().encode(raw.replaceAll('\r\n', '\n'))
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return previous.includes(Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join(''))
}
