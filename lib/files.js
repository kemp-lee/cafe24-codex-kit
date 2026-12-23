import { affected } from './links.js'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'

export const defaults = { ignore: [], entries: [], requiredModules: {}, failOn: 'error' }
const starter = {
  'AGENTS.md': `# Cafe24 Smart Design

- Keep <!--@layout(...)-->, <!--@import(...)-->, <!--@define(...)-->, <!--@js(...)--> and <!--@css(...)--> intact. Never strip comments.
- Preserve module names, repeated product rows, $count comments, {$name} and {$flag|display}. Check callers before moving files.
- Keep UTF-8 without BOM. Use synthetic data only. Never commit credentials or publish a skin.
- Run cafe24-codex-kit check . --json before and after edits. Compare snapshots with cafe24-codex-kit diff-map BASE TARGET.
- Review product, login and checkout in a test skin on mobile and desktop before requesting deployment.
`,
  '.gitignore':
    '.env*\n*.pem\n*.key\n*.p12\n.ftpconfig\n.vscode/sftp.json\nnode_modules/\n.DS_Store\n',
  '.cafe24-lint.json': JSON.stringify(defaults, null, 2) + '\n',
}
export function init(root) {
  fs.mkdirSync(root, { recursive: true })
  for (const [file, data] of Object.entries(starter)) {
    try {
      fs.writeFileSync(path.join(root, file), data, { flag: 'wx' })
      console.log('created', file)
    } catch (err) {
      if (err.code !== 'EEXIST') throw err
      console.log('kept', file)
    }
  }
}

export function config(root) {
  const file = path.join(root, '.cafe24-lint.json')
  try {
    if (!fs.lstatSync(file).isFile()) throw Error('expected regular file')
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
    const list = (a) => Array.isArray(a) && a.every((s) => typeof s === 'string' && s.trim())
    const local = (s) =>
      s.split('/').every((part) => part && part !== '.' && part !== '..') && !s.includes('\\')
    const template = (s) => local(s) && /\.html?$/i.test(s)
    const object = (a) => a && typeof a === 'object' && !Array.isArray(a)
    const cfg = { ...defaults, ...raw }
    if (
      !object(raw) ||
      Object.keys(raw).some((k) => !Object.hasOwn(defaults, k)) ||
      !list(cfg.ignore) ||
      !list(cfg.entries) ||
      !object(cfg.requiredModules) ||
      !cfg.ignore.every(local) ||
      !cfg.entries.every(template) ||
      !Object.keys(cfg.requiredModules).every(template) ||
      !Object.values(cfg.requiredModules).every(list) ||
      !['warning', 'error'].includes(cfg.failOn)
    )
      throw Error('invalid options')
    return cfg
  } catch (err) {
    if (err.code === 'ENOENT') return defaults
    throw Error('Invalid .cafe24-lint.json. Check JSON, keys and value types.')
  }
}

export function files(root, ignore = []) {
  const result = []
  const skip = new Set(['.git', 'node_modules', '.DS_Store'])
  function walk(dir) {
    for (const item of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = path.posix.join(dir, item.name)
      if (skip.has(item.name) || item.isSymbolicLink() || ignore.includes(rel)) continue
      if (item.isDirectory()) walk(rel)
      if (item.isFile()) result.push(rel)
    }
  }
  walk('')
  return result.sort()
}

function digest(file) {
  const hash = createHash('sha256')
  const fd = fs.openSync(file, 'r')
  try {
    const buffer = Buffer.allocUnsafe(65536)
    let count
    while ((count = fs.readSync(fd, buffer))) hash.update(buffer.subarray(0, count))
    return hash.digest('hex')
  } finally {
    fs.closeSync(fd)
  }
}

export function diff(base, target) {
  const before = new Set(files(base))
  const after = new Set(files(target))
  const rows = []
  const totals = { added: 0, deleted: 0, modified: 0 }
  for (const file of [...new Set([...before, ...after])].sort()) {
    let change
    if (!before.has(file)) change = 'added'
    else if (!after.has(file)) change = 'deleted'
    else if (digest(path.join(base, file)) !== digest(path.join(target, file))) change = 'modified'
    else continue
    totals[change]++
    rows.push({ group: file.includes('/') ? file.split('/')[0] + '/' : '(root)', file, change })
  }
  const changed = new Set(rows.map((row) => row.file))
  const impacted = changed.size
    ? new Set([...affected(base, before, changed), ...affected(target, after, changed)])
    : new Set()
  return { totals, rows, affected: [...impacted].sort() }
}
