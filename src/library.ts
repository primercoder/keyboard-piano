import { invoke, isTauri } from '@tauri-apps/api/core'
import { unzipSync } from 'fflate'
import { decodeScore, type Entry } from './scoreFormat'
export { decodeScore } from './scoreFormat'
import { builtins, songs, isSuperseded } from './songs'

const mb = 1024 * 1024
const storageKey = 'pianora.library.v1'
const base = songs.slice()
export function parsePack(bytes: Uint8Array, zip: boolean) {
  if (bytes.byteLength > (zip ? 16 : 2) * mb) throw Error('文件过大')
  const decoder = new TextDecoder('utf-8', { fatal: true })
  if (!zip) return [decodeScore(decoder.decode(bytes))]
  let total = 0,
    count = 0
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize, size, compression }) => {
      if (!/\.json$/i.test(name)) return false
      if (!/^(library\/)?[a-z0-9-]+\.json$/i.test(name)) throw Error('不支持的曲谱路径')
      total += originalSize
      if (
        ++count > 256 ||
        originalSize > 2 * mb ||
        total > 16 * mb ||
        (!compression && originalSize !== size)
      )
        throw Error('曲包超出限制')
      return true
    },
  })
  const entries = Object.values(files).map((data) => decodeScore(decoder.decode(data)))
  if (!entries.length) throw Error('未找到曲谱 JSON')
  if (new Set(entries.map((e) => e.id)).size !== count) throw Error('曲包包含重复曲目')
  return entries
}

let external = new Map<string, Entry>()
export let libraryDir = ''
export let libraryNotice = ''
export async function refreshLibrary() {
  const entries = new Map<string, Entry>()
  let files: string[],
    skipped = 0
  if (isTauri()) {
    ;[libraryDir, files, skipped] = await invoke<[string, string[], number]>('read_library')
  } else files = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
  for (const raw of files) {
    try {
      const entry = decodeScore(raw)
      if (entries.has(entry.id)) skipped++
      entries.set(entry.id, entry)
    } catch {
      skipped++
    }
  }
  external = entries
  const list = base.slice()
  for (const { id, piece, raw } of entries.values()) {
    if (await isSuperseded(id, raw)) continue
    const builtin = builtins.get(id)
    if (builtin) list[base.indexOf(builtin)] = piece
    else list.push(piece)
  }
  songs.splice(0, songs.length, ...list)
  libraryNotice = skipped ? '已跳过 ' + skipped + ' 个无效、重复或超限文件' : ''
}
export async function importPack(file: File) {
  if (file.size > 16 * mb) throw Error('曲包不可超过 16 MiB')
  const items = parsePack(new Uint8Array(await file.arrayBuffer()), /\.zip$/i.test(file.name))
  const next = new Map(external)
  for (const e of items) next.set(e.id, e)
  const files = Array.from(next.values(), (e) => e.raw)
  if (next.size > 256 || new Blob(files).size > 16 * mb)
    throw Error('曲库空间不足，请先整理已导入的曲目')
  if (isTauri()) await invoke('save_library', { files: items.map((e) => e.raw) })
  else localStorage.setItem(storageKey, JSON.stringify(files))
  await refreshLibrary()
  return items.length
}
