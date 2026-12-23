// Install exactly what a consumer receives. Keep npm offline and lifecycle scripts off.
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync, mkdtempSync, rmSync, cpSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'cafe24-pack-'))
const npm = (...args) =>
  execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
    encoding: 'utf8',
    env: { ...process.env, npm_config_offline: 'true' },
  })
try {
  const [pack] = JSON.parse(npm('pack', '--ignore-scripts', '--json', '--pack-destination', dir))
  const allowed = new Set([
    'package.json',
    'LICENSE',
    'README.md',
    'README.ko.md',
    'CHANGELOG.md',
    'bin/cafe24-codex-kit.js',
    'docs/demo-output.txt',
    'lib/check.js',
    'lib/files.js',
    'lib/html.js',
    'lib/links.js',
    ...[
      'css/base.css',
      'index.html',
      'js/shop.js',
      'layout/basic/layout.html',
      'member/login.html',
      'myshop/index.html',
      'order/basket.html',
      'product/detail.html',
    ].map((file) => 'examples/sample-skin/' + file),
  ])
  assert.deepEqual(new Set(pack.files.map((f) => f.path)), allowed)
  npm(
    'install',
    '--prefix',
    dir,
    '--ignore-scripts',
    '--no-audit',
    '--no-fund',
    join(dir, pack.filename),
  )
  const bin = join(dir, 'node_modules', '.bin', 'cafe24-codex-kit')
  const skin = join(dir, 'node_modules', pack.name, 'examples', 'sample-skin')
  const run = (...args) => spawnSync(bin, args, { cwd: dir, encoding: 'utf8' })
  assert.equal(run('--version').stdout.trim(), pack.version)
  const demo = run('check', skin)
  assert.equal(demo.status, 1, demo.stderr)
  assert.equal(demo.stdout, readFileSync('docs/demo-output.txt', 'utf8'))
  assert.ok(readFileSync('README.md', 'utf8').includes(demo.stdout))
  assert.equal(run('init', 'empty').status, 0)
  assert.equal(run('check', 'empty').status, 0)
  const after = join(dir, 'after')
  cpSync(skin, after, { recursive: true })
  writeFileSync(join(after, 'css/base.css'), 'body { color: #333; }\n')
  const map = run('diff-map', skin, after)
  assert.equal(map.status, 0)
  assert.ok(readFileSync('README.md', 'utf8').includes(map.stdout))
  console.log(pack.filename, pack.files.length, 'files, offline smoke test passed')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
