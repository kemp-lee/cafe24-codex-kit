import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { check } from '../lib/check.js'
import { diff } from '../lib/files.js'

test('625 synthetic pages share a layout and a deleted stylesheet', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'synthetic-skin-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const base = path.join(root, 'base')
  const target = path.join(root, 'target')
  const pages = Array.from({ length: 625 }, (_, i) => 'product/' + i + '.html')
  for (const dir of ['product', 'layout', 'css'])
    fs.mkdirSync(path.join(base, dir), { recursive: true })
  fs.writeFileSync(path.join(base, 'css/base.css'), 'body {}')
  fs.writeFileSync(
    path.join(base, 'layout/main.html'),
    `
    <meta name="viewport" content="width=device-width">
    <meta property="og:title" content="Sample">
    <meta property="og:image" content="/image.jpg">
    <!--@css(/css/base.css)--><!--@contents-->`,
  )
  for (const file of pages)
    fs.writeFileSync(
      path.join(base, file),
      '<!--@layout(/layout/main.html)--><div module="product_detail">{$name}</div>',
    )
  fs.cpSync(base, target, { recursive: true })
  fs.unlinkSync(path.join(target, 'css/base.css'))
  assert.deepEqual(check(base).diagnostics, [])
  const result = check(target)
  assert.equal(result.errors, 1)
  assert.equal(result.diagnostics[0].file, 'layout/main.html')
  const map = diff(base, target)
  assert.deepEqual(map.totals, { added: 0, deleted: 1, modified: 0 })
  assert.deepEqual(map.affected, ['layout/main.html', ...pages].sort())
})
