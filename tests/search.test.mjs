import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeMatcher, maskChatText, searchHistory } from '../src/search.js'

function user(seq, text, options = {}) {
  return {
    type: 'user/message', seq, time: 0, surfaceOp: options.surfaceOp ?? 'append',
    data: { id: `m${seq}`, source: { kind: options.source ?? 'user' }, content: [{ type: 'text', text }] },
  }
}

function assistant(seq, text) {
  return {
    type: 'assistant/message', seq, time: 0, surfaceOp: 'append',
    data: { turn: 2, step: 8, message: { content: [{ type: 'reasoning', text: 'private reasoning' }, { type: 'text', text }] } },
  }
}

const record = event => ({ type: 'event', event })

test('search matches Chinese and literal punctuation, and uses canonical chat anchors', () => {
  const match = makeMatcher(' 关键词 [A]+ ')
  const hit = match(user(3, '示例：关键词\n[a]+ 后续'))
  assert.equal(hit.match, '关键词 [a]+')
  assert.equal(hit.before, '示例：')
  assert.equal(hit.key, '13:input-messagem3')
  assert.equal(match(user(4, '关键词 AAA')), null)
  assert.equal(match(assistant(19, '关键词 [A]+')).key, '14:assistant-step2:8')
  assert.equal(makeMatcher('   '), null)
})

test('passive history is searched through the oldest page at a fixed cut', async () => {
  const requests = []
  const results = []
  await searchHistory(async request => {
    requests.push(request)
    return requests.length === 1
      ? { cursor: 200, records: [record(user(53, '命中')), record(assistant(187, '也命中'))], hasMore: true }
      : { cursor: 200, records: [record(user(1, '很早的命中'))], hasMore: false }
  }, makeMatcher('命中'), new AbortController().signal, batch => results.push(...batch))
  assert.deepEqual(requests, [{ maxMessages: 50 }, { maxMessages: 50, beforeSeq: 53, throughSeq: 200 }])
  assert.deepEqual(results.map(hit => hit.seq), [187, 53, 1])
})

test('replacements, system injections, reasoning, and tool outputs do not create matches', () => {
  const match = makeMatcher('private')
  assert.equal(match(user(2, 'private', { surfaceOp: 'replace' })), null)
  assert.equal(match(user(2, 'private', { source: 'system-notice' })), null)
  assert.equal(match(assistant(6, 'public reply')), null)
  assert.equal(match({ ...user(1, 'private'), type: 'tool/result' }), null)
})

test('credentials masked by native text rules do not leak into snippets', () => {
  const evaluator = ({ text }) => [{ id: 'secret', start: text.indexOf('example-key'), end: text.indexOf('example-key') + 11 }]
  const event = user(1, '设置 管理 本机 example-key')
  const mask = text => maskChatText(evaluator, text)
  assert.equal(makeMatcher('example-key', mask)(event), null)
  assert.match(makeMatcher('设置', mask)(event).after, /••••$/)
})

test('a non-advancing history page fails once and retains earlier results', async () => {
  let calls = 0
  const batches = []
  await assert.rejects(searchHistory(async () => {
    calls++
    return { cursor: 9, records: [record(user(5, '结果'))], hasMore: true }
  }, makeMatcher('结果'), new AbortController().signal, batch => batches.push(batch)), /did not advance/)
  assert.equal(calls, 2)
  assert.equal(batches.length, 1)
})

test('closing or switching session aborts the history read before publishing', async () => {
  const control = new AbortController()
  await assert.rejects(searchHistory(async (_request, signal) => {
    control.abort()
    assert.ok(signal.aborted)
    return { cursor: 3, records: [record(user(3, '命中'))], hasMore: false }
  }, makeMatcher('命中'), control.signal, () => assert.fail('An aborted request published results')), { name: 'AbortError' })
})
