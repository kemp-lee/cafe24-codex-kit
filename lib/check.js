import fs from 'node:fs'
import { localPath, payload } from './links.js'
import { join } from 'node:path'
import { config, files } from './files.js'
import { scan } from './html.js'

const names = ['layout', 'import', 'js', 'css', 'define']
function near(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return (
    a.slice(i + 1) === b.slice(i) ||
    b.slice(i + 1) === a.slice(i) ||
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && b[i] === a[i + 1] && a.slice(i + 2) === b.slice(i + 2))
  )
}

function inspect(root, file, paths, cfg, diagnostics, layouts, metadata) {
  const bytes = fs.readFileSync(join(root, file))
  let text
  const add = (line, rule, tip, severity = 'error') =>
    diagnostics.push({ file, line, severity, rule, tip })
  if (bytes.subarray(0, 3).equals(Buffer.from([239, 187, 191])))
    add(1, 'bom', 'Save as UTF-8 without BOM.', 'warning')
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    // Validate lines independently. A literal U+FFFD is itself valid UTF-8.
    const decoder = new TextDecoder('utf-8', { fatal: true })
    let line = 1,
      start = 0
    for (let i = 0; i <= bytes.length; i++) {
      if (i !== bytes.length && bytes[i] !== 10 && bytes[i] !== 13) continue
      try {
        decoder.decode(bytes.subarray(start, i))
      } catch {
        break
      }
      if (bytes[i] === 13 && bytes[i + 1] === 10) i++
      start = i + 1
      line++
    }
    add(line, 'encoding', 'Convert to UTF-8 before linting.')
    return
  }
  text = text.replace(/\r\n?/g, '\n')
  const starts = [0]
  for (const m of text.matchAll(/\n/g)) starts.push(m.index + 1)
  function lineAt(at) {
    let lo = 0,
      hi = starts.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (starts[mid] <= at) lo = mid + 1
      else hi = mid
    }
    return lo
  }
  function report(at, ...args) {
    add(lineAt(at), ...args)
  }
  for (const m of text.matchAll(/\b(?:console\s*\.\s*log\s*\(|TODO:|FIXME:)/g))
    report(m.index, 'debug', 'Review this debug marker before release.', 'warning')
  if (!/\.html?$/i.test(file)) return

  const seen = new Set()
  function reference(value, at, kind) {
    const dest = localPath(file, value)
    if (!dest) {
      if (kind === 'js' || kind === 'css') {
        const key = kind + ':remote:' + value
        if (seen.has(key)) report(at, 'duplicate', `Remove repeated @${kind} reference.`, 'warning')
        seen.add(key)
      }
      return
    }
    if (cfg.ignore.some((p) => dest === p || dest.startsWith(p + '/'))) return
    if (kind === 'layout') layouts.add(dest)
    if (kind === 'css' || kind === 'js') {
      const key = kind + ':' + dest
      if (seen.has(key)) report(at, 'duplicate', `Remove repeated @${kind} for ${dest}.`, 'warning')
      seen.add(key)
    }
    if (!paths.has(dest)) report(at, 'missing-path', `Restore ${dest} or correct the path.`)
  }
  function directive(body, at, open) {
    if (/^@\s+(?:layout|import|js|css|define)\b/.test(body)) {
      report(at, 'directive-syntax', 'Remove whitespace after @.')
      return
    }
    const name = /^@([\w-]+)/.exec(body)?.[1] ?? ''
    if (!names.includes(name)) {
      const suggestion = names.find((n) => near(name.toLowerCase(), n))
      if (suggestion) report(at, 'directive-typo', `Check spelling. Expected @${suggestion}.`)
      return
    }
    const arg = payload(body)
    if (open || !arg)
      report(at, 'directive-syntax', `Use <!--@${name}(...)--> with a nonempty argument.`)
    else if (name !== 'define') reference(arg, at, name)
  }

  const modules = new Set()
  const entry = cfg.entries.length
    ? cfg.entries.includes(file)
    : /^(?:layout\/(?:[^/]+\/)*(?:layout|main)|index)\.html?$/i.test(file) &&
      (!/^index\./i.test(file) || /<head[\s>]/i.test(text))
  const missing = new Set(['og:title', 'og:image', 'viewport'])
  const zoom = []
  function meta(attrs, at) {
    const key = (attrs.property || attrs.name || '').toLowerCase()
    if (!attrs.content?.trim()) return
    missing.delete(key)
    if (
      key === 'viewport' &&
      /user-scalable\s*=\s*(?:no|0)\b|maximum-scale\s*=\s*(?:0(?:\.\d+)?|1(?:\.0+)?)(?=\s|,|;|$)/i.test(
        attrs.content,
      )
    )
      zoom.push(at)
  }
  scan(text, { report, directive, modules, meta, reference })
  for (const id of cfg.requiredModules[file] ?? [])
    if (!modules.has(id.toLowerCase())) add(1, 'module-missing', `Restore required module="${id}".`)
  metadata.push({ file, entry, missing, zoomLines: zoom.map(lineAt) })
}

export function check(root) {
  const cfg = config(root)
  const paths = new Set(files(root, cfg.ignore))
  const diagnostics = []
  for (const file of new Set([...cfg.entries, ...Object.keys(cfg.requiredModules)])) {
    if (!paths.has(file))
      diagnostics.push({
        file,
        line: 1,
        rule: 'missing-template',
        severity: 'error',
        tip: 'Restore this configured template or update .cafe24-lint.json.',
      })
  }
  const layouts = new Set()
  const metadata = []
  let count = 0
  for (const file of paths) {
    if (!/\.(?:html?|[cm]?js|css)$/i.test(file)) continue
    inspect(root, file, paths, cfg, diagnostics, layouts, metadata)
    count++
  }
  // Layout references may appear after the layout in the directory listing.
  for (const { file, entry, missing, zoomLines } of metadata) {
    if (!entry && (cfg.entries.length || !layouts.has(file))) continue
    for (const key of missing)
      diagnostics.push({
        file,
        line: 1,
        rule: 'meta',
        severity: 'warning',
        tip: `Add a nonempty ${key} meta tag.`,
      })
    for (const line of zoomLines)
      diagnostics.push({
        file,
        line,
        rule: 'zoom',
        severity: 'warning',
        tip: 'Allow pinch zoom. Remove viewport scale restrictions.',
      })
  }
  diagnostics.sort((a, b) => (a.file === b.file ? a.line - b.line : a.file < b.file ? -1 : 1))
  const errors = diagnostics.filter((d) => d.severity === 'error').length
  return {
    files: count,
    errors,
    warnings: diagnostics.length - errors,
    failed: errors > 0 || (cfg.failOn === 'warning' && diagnostics.length > 0),
    diagnostics,
  }
}
