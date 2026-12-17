const PAGE_MESSAGES = 50
const QUERY_LIMIT = 160
const EXCERPT_PADDING = 60

const compactText = text => text.replace(/\s+/gu, ' ').trim()
const nodeKey = (kind, id) => `${kind.length}:${kind}${id}`

/** Read only committed chat text. Compaction replacements and injected context aren't chat messages. */
function messageFrom(event) {
  if (event?.surfaceOp !== 'append') return null
  const data = event.data
  if (event.type === 'user/message' && data?.source?.kind === 'user' && typeof data.id === 'string') {
    return { role: 'user', key: nodeKey('input-message', data.id), content: data.content }
  }
  if (event.type === 'assistant/message' && Number.isSafeInteger(data?.turn) && Number.isSafeInteger(data.step)) {
    return { role: 'assistant', key: nodeKey('assistant-step', `${data.turn}:${data.step}`), content: data.message?.content }
  }
  return null
}

/** Use the conversation's registered secret masks when forming search previews. */
export function maskChatText(evaluator, text) {
  if (!evaluator) return text
  const secrets = evaluator({ text, facts: {} }).filter(node => node.id === 'secret')
  if (secrets.length === 0) return text
  let start = 0
  let masked = ''
  for (const secret of secrets) {
    masked += text.slice(start, secret.start) + '••••'
    start = secret.end
  }
  return masked + text.slice(start)
}

function excerpt(text, match) {
  const start = Math.max(0, match.index - EXCERPT_PADDING)
  const end = Math.min(text.length, match.index + match[0].length + EXCERPT_PADDING)
  return {
    before: (start > 0 ? '…' : '') + text.slice(start, match.index),
    match: match[0],
    after: text.slice(match.index + match[0].length, end) + (end < text.length ? '…' : ''),
  }
}

/** Match a literal phrase with case-insensitive lettering and collapsed whitespace. */
export function makeMatcher(query, mask) {
  const phrase = compactText(query).slice(0, QUERY_LIMIT)
  if (!phrase) return null
  const pattern = new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'iu')
  return event => {
    const message = messageFrom(event)
    if (!Array.isArray(message?.content)) return null
    const original = message.content
      .filter(block => block?.type === 'text' && typeof block.text === 'string')
      .map(block => block.text)
      .join('\n')
    const raw = compactText(original)
    if (!pattern.test(raw)) return null
    const text = mask ? compactText(mask(original)) : raw
    const match = pattern.exec(text)
    if (!match) return null
    return {
      role: message.role,
      key: message.key,
      seq: event.seq,
      time: event.time,
      ...excerpt(text, match),
    }
  }
}

/** Search a fixed history cut in newest-first order. Only bounded snippets survive each page. */
export async function searchHistory(readPage, match, signal, publish) {
  let beforeSeq
  let throughSeq
  for (;;) {
    signal.throwIfAborted()
    const request = { maxMessages: PAGE_MESSAGES }
    if (beforeSeq !== undefined) {
      request.beforeSeq = beforeSeq
      request.throughSeq = throughSeq
    }
    const page = await readPage(request, AbortSignal.any([signal, AbortSignal.timeout(20_000)]))
    signal.throwIfAborted()
    if (!Array.isArray(page?.records) || !Number.isSafeInteger(page.cursor) || typeof page.hasMore !== 'boolean') {
      throw new Error('Invalid session history page')
    }
    throughSeq ??= page.cursor
    const oldest = page.records[0]?.event?.seq
    if (page.hasMore && (!Number.isSafeInteger(oldest) || oldest <= 0 || (beforeSeq !== undefined && oldest >= beforeSeq))) {
      throw new Error('Session history did not advance')
    }
    const hits = []
    for (let index = page.records.length - 1; index >= 0; index--) {
      const hit = match(page.records[index]?.event)
      if (hit) hits.push(hit)
    }
    publish(hits)
    if (!page.hasMore) return
    beforeSeq = oldest
  }
}
