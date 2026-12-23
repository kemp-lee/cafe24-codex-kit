import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { check } from '../lib/check.js'
import { diff } from '../lib/files.js'

function tree(t, data = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  for (const [file, content] of Object.entries(data)) {
    const dest = path.join(root, file)
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.writeFileSync(dest, content)
  }
  return root
}
const cli = (...args) =>
  spawnSync(process.execPath, ['bin/cafe24-codex-kit.js', ...args], { encoding: 'utf8' })
const lint = (t, source) => check(tree(t, { 'page.html': source })).diagnostics
const rules = (list) => list.map((d) => d.rule)

for (const name of ['layout', 'import', 'css', 'js', 'define']) {
  test('@' + name + ' malformed, misspelled and empty', (t) => {
    const d = lint(t, `<!--@${name}(a-->\n<!--@${name}x(a)-->\n<!--@${name}()-->`)
    assert.deepEqual(rules(d), ['directive-syntax', 'directive-typo', 'directive-syntax'])
    assert.deepEqual(
      d.map((x) => x.line),
      [1, 2, 3],
    )
  })
}
test('valid directives, dynamic and external paths', (t) => {
  const root = tree(t, {
    'a.HTM': '<!--@layout(/base.html)--><!--@define(foo=bar)--><!--@contents-->',
    'base.html':
      '<meta property="og:title" content="a"><meta property="og:image" content="b"><meta name="viewport" content="width=device-width"><!--@import(./nav.htm)--><!--@js(https://example.org/a.js)-->',
    'nav.htm': '<!--@css(//cdn.test/a.css)--><!--@js({$asset})-->',
  })
  assert.deepEqual(check(root).diagnostics, [])
})
test('duplicates are per template, resolved, query independent', (t) => {
  const root = tree(t, {
    'p/a.html':
      '<!--@js(../a.js)--><!--@js(/a.js?v=1)--><!--@css(/a.css)--><!--@css(../a.css#v)-->',
    'b.html': '<!--@js(a.js)-->',
    'a.js': '',
    'a.css': '',
  })
  assert.deepEqual(rules(check(root).diagnostics), ['duplicate', 'duplicate'])
})
test('case-sensitive missing references with Korean paths', (t) => {
  const d = lint(t, '\r\n<!--@import(상품.html)--><!--@css(../x.css)-->')
  assert.deepEqual(rules(d), ['missing-path', 'missing-path'])
  assert.match(d[0].tip, /상품/)
  assert.equal(d[0].line, 2)
})
test('module shape and conservative omission', (t) => {
  const s =
    '<div module></div><div module=x_y><div module="bad name"><p class="xans-product-detail">'
  assert.deepEqual(rules(lint(t, s)), [
    'module-format',
    'module-format',
    'module-format',
    'module-missing',
  ])
  assert.deepEqual(
    lint(
      t,
      `<div data-module="bad" title="a > b" module='MyShop_OrderHistoryNologin'>
    <div module="product_listmain_[seq]">{$name|display}</div><p>{$foo}</p>`,
    ),
    [],
  )
})
test('required modules and severity config', (t) => {
  const root = tree(t, {
    'a.html': '<div></div>',
    '.cafe24-lint.json': '{"requiredModules":{"a.html":["product_detail"]}}',
  })
  assert.deepEqual(rules(check(root).diagnostics), ['module-missing'])
})
test('encoding byte errors and BOM', (t) => {
  const d = lint(t, Buffer.from([239, 187, 191, 10, 255]))
  assert.deepEqual(rules(d), ['bom', 'encoding'])
  assert.equal(d[1].line, 2)
})
test('debug markers including CR newlines', (t) => {
  const d = lint(t, 'TODO:\rFIXME:\rconsole.log (1)')
  assert.deepEqual(
    d.map((x) => x.line),
    [1, 2, 3],
  )
  assert.ok(d.every((x) => x.rule === 'debug' && x.severity === 'warning'))
})
test('raw content and quoted attributes do not become tags', (t) => {
  assert.deepEqual(
    lint(
      t,
      `<!-- <script> --><SCRIPT>const x = '<div module="">';</SCRIPT>
    <style>/* <script> */</style><textarea><!--@css(x)--></textarea>`,
    ),
    [],
  )
})
test('broken tag pairs, comment and directive', (t) => {
  assert.deepEqual(rules(lint(t, '</script><style><!--@js(x)')), [
    'tag-pair',
    'tag-pair',
    'comment-open',
    'directive-syntax',
  ])
  assert.deepEqual(rules(lint(t, '<script></style>')), ['tag-pair', 'tag-pair'])
})
test('entry meta ignores comments, accepts reordered attributes', (t) => {
  const root = tree(t, {
    'layout/basic/main.html': `<!--<meta property="og:image" content="foo">-->
  <META content='test' property='og:title'><meta name="viewport" content="maximum-scale=1.0">`,
    'layout/basic/header.html': '',
    'index.html': '<!--@layout(/layout/basic/main.html)-->',
  })
  const d = check(root).diagnostics
  assert.deepEqual(rules(d), ['meta', 'zoom'])
  assert.match(d[0].tip, /og:image/)
})
test('custom entry and warning gate', (t) => {
  const root = tree(t, {
    'a.html': '',
    'tmp/b.js': 'TODO:',
    '.cafe24-lint.json': '{"ignore":["tmp"],"entries":["a.html"],"failOn":"warning"}',
  })
  assert.equal(check(root).warnings, 3)
  assert.equal(cli('check', root).status, 1)
})
test('init is additive and reusable', (t) => {
  const root = tree(t, { 'AGENTS.md': 'mine' })
  assert.equal(cli('init', root).status, 0)
  assert.equal(fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8'), 'mine')
  assert.match(cli('init', root).stdout, /kept .gitignore/)
  assert.equal(check(root).failed, false)
})
test('diff handles binary, root and nested changes', (t) => {
  const a = tree(t, { 'order/a': 'a', 'css/a': Buffer.from([255]), z: '', '.git/a': '' })
  const b = tree(t, { 'css/a': Buffer.from([254]), a: '', z: '' })
  const result = diff(a, b)
  assert.deepEqual(result.totals, { added: 1, deleted: 1, modified: 1 })
  assert.deepEqual(
    result.rows.map((r) => r.group),
    ['(root)', 'css/', 'order/'],
  )
  assert.deepEqual(JSON.parse(cli('diff-map', a, b, '--json').stdout), result)
  assert.match(cli('diff-map', a, b).stdout, /order\/ \+0 -1 ~0/)
})
test('usage, invalid config, missing root and JSON errors', (t) => {
  const root = tree(t, { '.cafe24-lint.json': '{"ignore":true}' })
  assert.equal(cli('diff-map', root).status, 2)
  assert.equal(cli('check', '--typo').status, 2)
  assert.equal(cli('check', root).status, 2)
  const result = cli('check', root + '/missing', '--json')
  assert.equal(result.status, 2)
  assert.ok(JSON.parse(result.stderr).error)
  assert.equal(cli('--version').stdout.trim(), '0.1.0')
})
test('real sample output, JSON and exit status', () => {
  const sample = 'examples/sample-skin'
  const result = cli('check', sample)
  assert.equal(result.status, 1)
  assert.equal(result.stdout, fs.readFileSync('docs/demo-output.txt', 'utf8'))
  assert.deepEqual(JSON.parse(cli('check', '--json', sample).stdout), check(sample))
})
test('HTML assets, encoded paths, dynamic URLs and storefront routes', (t) => {
  const root = tree(t, {
    'img/a b.jpg': '',
    'p.htm': `<img src="img/a%20b.jpg"><link href="/x.css" rel="stylesheet">
      <img src="{$image}"><a href="/category/2/">go</a>
      <script src="x.js"></script><video poster="x.png"></video>
      <img src="data:image/png;base64,A"><link rel="canonical" href="foo">`,
  })
  const d = check(root).diagnostics
  assert.deepEqual(rules(d), Array(3).fill('missing-path'))
  assert.deepEqual(
    d.map((x) => x.line),
    [1, 3, 3],
  )
})
test('missing configured templates fail even when the tree is empty', (t) => {
  const root = tree(t, {
    '.cafe24-lint.json': '{"entries":["p.html"],"requiredModules":{"p.html":["a_b"]}}',
  })
  assert.deepEqual(rules(check(root).diagnostics), ['missing-template'])
})
test('parenthesis balance, missing @, swapped letters, unknown extensions', (t) => {
  const d = lint(
    t,
    '<!--@define(x(y)--><!--@define(x(y))--><!--css(x)--><!--@improt(a)--><!--@custom(foo)-->',
  )
  assert.deepEqual(rules(d), ['directive-syntax', 'directive-syntax', 'directive-typo'])
})
test('diff follows shared layouts, deletions and cycles without duplicates', (t) => {
  const pages = {
    'index.html': '<!--@layout(/layout/a.html)-->',
    'layout/a.html': '<!--@import(b.html)-->',
    'layout/b.html': '<!--@import(a.html)--><img src="/img/a.png">',
  }
  const a = tree(t, { ...pages, 'img/a.png': 'a' })
  const b = tree(t, pages)
  assert.deepEqual(diff(a, b).affected, Object.keys(pages))
  assert.deepEqual(diff(b, a).affected, Object.keys(pages))
  assert.deepEqual(diff(a, a).affected, [])
  assert.match(cli('diff-map', a, b).stdout, /Unchanged templates to preview/)
})
test('symlinks and dependency trees are skipped', (t) => {
  const outside = tree(t, { 'a.html': 'TODO:' })
  const root = tree(t, { 'node_modules/x.html': 'TODO:', '.git/tmp.js': 'TODO:' })
  fs.symlinkSync(outside, path.join(root, 'link'), 'junction')
  assert.equal(check(root).files, 0)
  assert.deepEqual(diff(root, tree(t)).rows, [])
})
test('layout targets outside conventional folders are checked', (t) => {
  const root = tree(t, { 'a.html': '', 'z.html': '<!--@layout(a.html)-->' })
  assert.deepEqual(rules(check(root).diagnostics), ['meta', 'meta', 'meta'])
  assert.equal(check(root).failed, false)
})
test('ignored remote folders do not report missing assets', (t) => {
  const root = tree(t, {
    'a.html': '<img src="/web/upload/a.jpg"><img src="/web/uploads/b.jpg">',
    '.cafe24-lint.json': '{"ignore":["web/upload"]}',
  })
  assert.deepEqual(rules(check(root).diagnostics), ['missing-path'])
})
test('recover at next directive after an unterminated comment', (t) => {
  const d = lint(t, '<!--@css(foo)\n<!--@ js(foo)-->\n<!--@import(missing)-->')
  assert.deepEqual(rules(d), [
    'comment-open',
    'directive-syntax',
    'directive-syntax',
    'missing-path',
  ])
})
test('literal replacement character before broken UTF-8 preserves line number', (t) => {
  const d = lint(t, Buffer.concat([Buffer.from('�\r\n정상\r'), Buffer.from([0xc3])]))
  assert.equal(d[0].line, 3)
})
test('config rejects non-template entries and root escapes', (t) => {
  for (const cfg of [
    { entries: ['a.js'] },
    { ignore: ['../x'] },
    { requiredModules: { 'a.txt': [] } },
    { typo: true },
  ])
    assert.throws(() => check(tree(t, { '.cafe24-lint.json': JSON.stringify(cfg) })), /Invalid/)
})
test('sample release workflow from broken skin to passing gate', (t) => {
  const root = tree(t)
  fs.cpSync('examples/sample-skin', root, { recursive: true })
  fs.writeFileSync(path.join(root, 'product/price.html'), '<span>{$price}</span>')
  fs.writeFileSync(
    path.join(root, 'order/basket.html'),
    '<section module="Order_BasketPackage"></section>',
  )
  assert.equal(cli('check', root).status, 0)
  assert.equal(check(root).warnings, 4)
})
test('identical remote scripts are flagged without leaking query strings', (t) => {
  const d = lint(t, '<!--@js(https://example.org/a.js?v=test)-->'.repeat(2))
  assert.deepEqual(rules(d), ['duplicate'])
  assert.doesNotMatch(d[0].tip, /v=test/)
})
test('default root, additive init, help and clean JSON', (t) => {
  const root = tree(t, { '.gitignore': 'mine', 'a.html': '<p>안녕하세요</p>' })
  const run = (...args) =>
    spawnSync(process.execPath, [path.resolve('bin/cafe24-codex-kit.js'), ...args], {
      cwd: root,
      encoding: 'utf8',
    })
  assert.match(run('--help').stdout, /diff-map/)
  assert.equal(run('init').status, 0)
  assert.equal(fs.readFileSync(path.join(root, '.gitignore'), 'utf8'), 'mine')
  assert.match(fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8'), /@import/)
  assert.deepEqual(JSON.parse(run('check', '--json').stdout), {
    files: 1,
    errors: 0,
    warnings: 0,
    failed: false,
    diagnostics: [],
  })
})
test('multiple module attributes, an unterminated quote and a bad case', (t) => {
  const d = lint(t, '<div module="A_b" module="C_d">\n<!--@LAYOUT(x)-->\n<p module="x_y>')
  assert.deepEqual(rules(d), ['module-format', 'directive-typo', 'module-format'])
})
test('zoom checks distinguish 1.0 from larger limits', (t) => {
  for (const scale of ['1', '1.0', '1.5', '10']) {
    const root = tree(t, {
      'index.html': `<head><meta name="viewport" content="width=device-width, maximum-scale=${scale}"></head>`,
    })
    assert.equal(rules(check(root).diagnostics).includes('zoom'), Number(scale) <= 1)
  }
})
test('explicit relative file links are checked without treating routes as files', (t) => {
  const d = lint(
    t,
    `<a href="./gone.html?x=1">Link</a><a href="/order/form.html">Go</a>
    <a href="#section">Top</a><a href="https://example.org/manual.pdf">Manual</a>`,
  )
  assert.deepEqual(rules(d), ['missing-path'])
  assert.match(d[0].tip, /gone.html/)
})
