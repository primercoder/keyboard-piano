import { invoke, isTauri } from '@tauri-apps/api/core'
import type { Piano } from './sound'
import type { Piece } from './performance'

const hz = 44100
export function wavHeader(frames: number) {
  const size = frames * 4
  if (!Number.isSafeInteger(size) || size < 0 || size > 0xffffffff - 36)
    throw Error('曲目超出 WAV 文件大小限制')
  const header = new Uint8Array(44),
    view = new DataView(header.buffer)
  const encoder = new TextEncoder()
  header.set(encoder.encode('RIFF'))
  header.set(encoder.encode('WAVEfmt '), 8)
  header.set(encoder.encode('data'), 36)
  view.setUint32(4, size + 36, true)
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 2, true)
  view.setUint32(24, hz, true)
  view.setUint32(28, hz * 4, true)
  view.setUint16(32, 4, true)
  view.setUint16(34, 16, true)
  view.setUint32(40, size, true)
  return header
}
export function pcm(left: Float32Array, right: Float32Array) {
  const bytes = new Uint8Array(4 * left.length)
  const view = new DataView(bytes.buffer)
  for (let i = 0; i < left.length; i++) {
    view.setInt16(4 * i, Math.round(Math.max(-1, Math.min(1, left[i])) * 32767), true)
    view.setInt16(4 * i + 2, Math.round(Math.max(-1, Math.min(1, right[i])) * 32767), true)
  }
  return bytes
}
export function filename(title: string) {
  const name =
    Array.from(title.replace(/[\\/:*?"<>|\p{Cc}]/gu, '-'))
      .slice(0, 54)
      .join('')
      .trim()
      .replace(/[. ]+$/, '') || 'Pianora'
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name) ? '_' + name : name
}

export async function exportWav(
  piano: Piano,
  piece: Piece,
  rate: number,
  preset: number,
  signal: AbortSignal,
  progress: (v: number) => void,
) {
  const name = filename(piece.title)
  const frames = Math.ceil((piece.length / (1000 * rate) + 2.35) * hz)
  const desktop = isTauri(),
    parts: BlobPart[] = []
  const write = async (data: Uint8Array<ArrayBuffer>) => {
    signal.throwIfAborted()
    if (desktop) await invoke('write_audio', data)
    else parts.push(data)
  }
  const header = wavHeader(frames)
  if (desktop) await invoke('begin_export', { name })
  try {
    await write(header)
    let done = 0
    for await (const { buffer, skip } of piano.render(piece, rate, preset, frames, hz)) {
      const left = buffer.getChannelData(0),
        right = buffer.getChannelData(1)
      for (let i = skip; i < buffer.length; i += hz * 3) {
        const end = Math.min(i + hz * 3, buffer.length)
        await write(pcm(left.subarray(i, end), right.subarray(i, end)))
        done += end - i
        progress(done / frames)
      }
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    signal.throwIfAborted()
    if (desktop) return await invoke<string>('finish_export', { commit: true })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob(parts, { type: 'audio/wav' }))
    link.download = name + '.wav'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 60000)
    return link.download
  } catch (e) {
    if (desktop) await invoke('finish_export', { commit: false })
    throw e
  }
}
