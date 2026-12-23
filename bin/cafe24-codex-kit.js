#!/usr/bin/env node
import { init, diff } from '../lib/files.js'
import { check } from '../lib/check.js'
import { createRequire } from 'node:module'

const usage = `cafe24-codex-kit init [dir]
cafe24-codex-kit check [dir] [--json]
cafe24-codex-kit diff-map <baseDir> <targetDir> [--json]`
const [command, ...args] = process.argv.slice(2)
const json = args.includes('--json')
const dirs = args.filter((a) => a !== '--json')

try {
  if (dirs.some((d) => d.startsWith('-')) || args.length > dirs.length + 1) throw Error(usage)
  if (!command || command === '--help' || command === '-h') console.log(usage)
  else if (command === '--version')
    console.log(createRequire(import.meta.url)('../package.json').version)
  else if (command === 'init' && !json && dirs.length <= 1) init(dirs[0] ?? '.')
  else if (command === 'check' && dirs.length <= 1) {
    const result = check(dirs[0] ?? '.')
    if (json) console.log(JSON.stringify(result, null, 2))
    else {
      for (const d of result.diagnostics)
        console.log(`${d.file}:${d.line}  ${d.severity}  ${d.rule}  ${d.tip}`)
      console.log(`${result.files} files | ${result.errors} errors | ${result.warnings} warnings`)
    }
    if (result.failed) process.exitCode = 1
  } else if (command === 'diff-map' && dirs.length === 2) {
    const result = diff(...dirs)
    if (json) console.log(JSON.stringify(result, null, 2))
    else {
      const { added, deleted, modified } = result.totals
      console.log(`+${added} added  -${deleted} deleted  ~${modified} modified`)
      const groups = new Set(result.rows.map((row) => row.group))
      for (const group of groups) {
        const rows = result.rows.filter((row) => row.group === group)
        console.log(
          group,
          ...['added', 'deleted', 'modified'].map(
            (k, i) => '+-~'[i] + rows.filter((r) => r.change === k).length,
          ),
        )
        for (const r of rows) console.log(' ', r.change, r.file)
      }
      if (result.affected.length) {
        console.log('Unchanged templates to preview')
        for (const file of result.affected) console.log(' ', file)
      }
    }
  } else throw Error(usage)
} catch (err) {
  console.error(json ? JSON.stringify({ error: err.message }) : err.message)
  process.exitCode = 2
}
