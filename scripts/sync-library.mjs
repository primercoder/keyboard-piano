import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { decodeScore } from '../src/scoreFormat.ts'

const url = 'https://github.com/primercoder/keyboard-piano-library.git'
const local = '../keyboard-piano-library/library'
const cache = 'node_modules/.cache/pianora-library.git'
const output = 'src/generated/library.json'
const git = (...args) =>
  execFileSync('git', ['--git-dir', cache, ...args], {
    encoding: 'utf8',
    maxBuffer: 2 * 1024 * 1024,
    timeout: 30000,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  })
function latest() {
  if (!existsSync(join(cache, 'HEAD'))) {
    mkdirSync(cache, { recursive: true })
    git('init', '--bare', '--quiet')
  }
  git('fetch', '--quiet', '--no-tags', '--depth=1', url, 'refs/heads/main')
  const revision = git('rev-parse', 'FETCH_HEAD').trim()
  const tree = revision + ':library'
  return {
    source: revision,
    names: git('ls-tree', '--name-only', tree).trim().split('\n'),
    read: (name) => git('show', tree + '/' + name),
  }
}
function directory(path) {
  return {
    source: path,
    names: readdirSync(path),
    read: (name) => readFileSync(join(path, name), 'utf8'),
  }
}
function resolve() {
  if (process.env.PIANORA_LIBRARY_DIR) return directory(process.env.PIANORA_LIBRARY_DIR)
  if (process.argv.includes('--offline-first') && existsSync(local)) return directory(local)
  if (!process.argv.includes('--offline-first') || !existsSync(output)) {
    try {
      return latest()
    } catch (e) {
      console.warn('无法同步远程曲库，尝试离线构建。', e.message)
    }
  }
  if (existsSync(local)) return directory(local)
  if (!existsSync(output)) throw Error('没有可用的曲库，请联网重试或设置 PIANORA_LIBRARY_DIR')
  const previous = JSON.parse(readFileSync(output, 'utf8'))
  return {
    source: previous.source,
    names: Object.keys(previous.files),
    read: (name) => previous.files[name],
  }
}
const input = resolve()
const files = {}
let size = 0
for (const name of input.names.filter((n) => n.endsWith('.json')).sort()) {
  if (!/^[a-z0-9-]{1,64}\.json$/.test(name)) throw Error('非法文件名 ' + name)
  const data = input.read(name)
  size += Buffer.byteLength(data)
  if (
    Buffer.byteLength(data) > 2 * 1024 * 1024 ||
    size > 16 * 1024 * 1024 ||
    decodeScore(data).id + '.json' !== name
  )
    throw Error('无效的曲谱文件 ' + name)
  files[name] = data
}
const count = Object.keys(files).length
if (!count || count > 256) throw Error('无效的曲库大小')
const json = JSON.stringify({ source: input.source, files })
mkdirSync('src/generated', { recursive: true })
if (!existsSync(output) || readFileSync(output, 'utf8') !== json) writeFileSync(output, json)
console.log('内置曲库', count, '首 ·', input.source)
