import { invoke, isTauri } from '@tauri-apps/api/core'
import { unzipSync } from 'fflate'
import { score, type Piece, type Stroke } from './performance'
import { builtins, songs } from './songs'

const mb = 1024 * 1024
const storageKey = 'pianora.library.v1'
const base = songs.slice()
type Entry = { id: string; piece: Piece; raw: string }
const bounded = (s: unknown, n: number) =>
  typeof s === 'string' && s.trim().length > 0 && s.length <= n
export function decodeScore(raw: string): Entry {
  const { format, id, title, author, kind, notes, length } = JSON.parse(raw)
  if (
    format !== 'pianora-1' ||
    typeof id !== 'string' ||
    !/^[a-z0-9-]{1,64}$/.test(id) ||
    !bounded(title, 100) ||
    !bounded(author, 100) ||
    !bounded(kind, 32) ||
    !Array.isArray(notes) ||
    !notes.length ||
    notes.length > 50000 ||
    !Number.isFinite(length) ||
    length <= 0 ||
    length > 3600000
  )
    throw Error('无效曲谱格式')
  let last = -1
  const strokes: Stroke[] = notes.map((row, i) => {
    if (!Array.isArray(row) || row.length < 3 || row.length > 5) throw Error('音符格式错误')
    const [pitch, at, off, velocity = 100, ringUntil = off] = row
    if (
      !row.every(Number.isFinite) ||
      !Number.isInteger(pitch) ||
      pitch < 21 ||
      pitch > 108 ||
      at < 0 ||
      at < last ||
      off <= at ||
      ringUntil < off ||
      ringUntil > length ||
      velocity < 1 ||
      velocity > 127 ||
      (i >= 128 && at - notes[i - 128][1] < 1000)
    )
      throw Error('音符或时间戳无效 · ' + title)
    last = at
    return { pitch, at, off, velocity, ringUntil }
  })
  return { id, piece: score(title, author, kind, strokes, length), raw }
}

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
  for (const { id, piece } of entries.values()) {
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
