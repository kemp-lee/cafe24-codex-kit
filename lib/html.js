// A small source scanner. Keep offsets in the original string for diagnostics.
function endOfTag(text, start) {
  let quote = ''
  for (let i = start; i < text.length; i++) {
    const c = text[i]
    if (quote) {
      if (c === quote) quote = ''
    } else if (c === '"' || c === "'") quote = c
    else if (c === '>') return i
    else if (c === '<') return -1
  }
  return -1
}

export function scan(text, { report, directive, modules, meta, reference }) {
  const token = /<!--|<(\/?)([a-z][\w:-]*)(?=[\s/>]|$)/gi
  const boundary = /<!--|-->/g
  let match
  while ((match = token.exec(text))) {
    const at = match.index
    if (match[0] === '<!--') {
      boundary.lastIndex = token.lastIndex
      const next = boundary.exec(text)
      const end = next?.index ?? -1
      if (next?.[0] === '<!--') {
        report(at, 'comment-open', 'Close the comment before starting another one.')
        const part = text.slice(token.lastIndex, end).trim()
        if (part.startsWith('@')) directive(part, at, true)
        token.lastIndex = end
        continue
      }
      const body = text.slice(token.lastIndex, end < 0 ? undefined : end).trim()
      if (end < 0) report(at, 'comment-open', 'Close the comment with -->.')
      if (/^(layout|import|js|css|define)\s*\(/.test(body))
        report(at, 'directive-syntax', 'Restore @ before the directive name.')
      if (body.startsWith('@')) directive(body, at, end < 0)
      if (end < 0) break
      token.lastIndex = end + 3
      continue
    }
    const tag = match[2].toLowerCase()
    const end = endOfTag(text, token.lastIndex)
    const raw = tag === 'script' || tag === 'style'
    if (end < 0) {
      if (raw) report(at, 'tag-pair', `Repair the <${tag}> tag.`)
      if (/\bmodule\b/i.test(text.slice(token.lastIndex).split('<', 1)[0]))
        report(at, 'module-format', 'Close the module value and tag.')
      continue
    }
    const source = text.slice(token.lastIndex, end)
    token.lastIndex = end + 1
    if (match[1]) {
      if (raw) report(at, 'tag-pair', `Remove stray </${tag}> or restore its opener.`)
      continue
    }
    const attrs = Object.create(null)
    const attribute = /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g
    for (const a of source.matchAll(attribute)) {
      const key = a[1].toLowerCase()
      const value = a[2] ?? a[3] ?? a[4] ?? ''
      if (key === 'module') {
        if (key in attrs || a[4] || !/^[a-z][a-z0-9]*(?:_[a-z0-9]+)+(?:_\[seq\])?$/i.test(value))
          report(
            at + match[0].length + a.index,
            'module-format',
            'Use one quoted module such as module="product_detail".',
          )
        else modules.add(value.toLowerCase())
      }
      attrs[key] = value
    }
    if (!('module' in attrs) && /(?:^|\s)xans-[\w-]+/i.test(attrs.class))
      report(
        at,
        'module-missing',
        'Check the xans class against the original module attribute.',
        'warning',
      )
    if (['script', 'img', 'source', 'audio', 'video', 'track', 'iframe'].includes(tag))
      reference(attrs.src, at, 'asset')
    // Only explicit relative file links. Root routes may be platform endpoints.
    if (
      tag === 'a' &&
      attrs.href &&
      !attrs.href.startsWith('/') &&
      /\.(?:html?|css|js|pdf|png|jpe?g|svg|webp|gif|avif)$/i.test(attrs.href.split(/[?#]/)[0])
    )
      reference(attrs.href, at, 'asset')
    if (tag === 'video') reference(attrs.poster, at, 'asset')
    if (tag === 'link' && /\b(stylesheet|icon|preload|modulepreload)\b/i.test(attrs.rel))
      reference(attrs.href, at, 'asset')
    if (tag === 'meta') meta(attrs, at)
    if (raw || tag === 'textarea' || tag === 'title') {
      const close = new RegExp('</' + tag + '\\s*>', 'ig')
      close.lastIndex = token.lastIndex
      if (close.exec(text)) token.lastIndex = close.lastIndex
      else if (raw) report(at, 'tag-pair', `Add </${tag}>.`)
    }
  }
}
