import { posix, join } from 'node:path'
import fs from 'node:fs'
import { scan } from './html.js'

export function localPath(file, value) {
  const url = value?.trim()
  if (!url || /^(?:[a-z][\w+.-]*:|\/\/|#|\?)/i.test(url) || /[{}]/.test(url)) return
  let pathname = url.split(/[?#]/)[0]
  try {
    pathname = decodeURIComponent(pathname)
  } catch {
    /* literal filename */
  }
  return posix.normalize(
    pathname.startsWith('/') ? pathname.slice(1) : posix.join(posix.dirname(file), pathname),
  )
}

export function payload(body) {
  const arg = /^@\w+\s*\(([\s\S]*)\)$/.exec(body)?.[1].trim()
  if (!arg || /<!--/.test(arg)) return
  let depth = 0
  for (const c of arg) {
    if (c === '(') depth++
    if (c === ')' && --depth < 0) return
  }
  if (depth === 0) return arg
}

// Traverse both snapshots separately so deleted includes keep their callers.
export function affected(root, paths, changed) {
  const callers = new Map()
  for (const file of paths) {
    if (!/\.html?$/i.test(file)) continue
    function reference(url) {
      const dest = localPath(file, url)
      if (!dest) return
      if (!callers.has(dest)) callers.set(dest, new Set())
      callers.get(dest).add(file)
    }
    scan(fs.readFileSync(join(root, file), 'utf8'), {
      report() {},
      modules: new Set(),
      meta() {},
      reference,
      directive(body) {
        if (/^@(layout|import|css|js)\b/.test(body)) reference(payload(body))
      },
    })
  }
  const queue = new Set(changed)
  const result = new Set()
  for (const dest of queue) {
    for (const caller of callers.get(dest) ?? []) {
      if (!changed.has(caller)) result.add(caller)
      queue.add(caller)
    }
  }
  return result
}
