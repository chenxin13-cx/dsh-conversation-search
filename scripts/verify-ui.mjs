import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const profileDir = process.env.DSH_PROFILE_DIR ?? join(process.env.HOME ?? '', '.dsh', 'profiles', 'desktop')
const require = createRequire(join(profileDir, 'package.json'))
const reactDomPackage = require.resolve('react-dom/package.json')
const reactDomRoot = dirname(reactDomPackage)
const resolveFromProfile = packagePath => require.resolve(packagePath)
const resolveFromReactDom = packagePath => createRequire(join(reactDomRoot, 'package.json')).resolve(packagePath)
const browserPath = process.env.PUPPETEER_EXECUTABLE_PATH
  ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser = await require('puppeteer-core').launch({ executablePath: browserPath, headless: true })

try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewport({ width: 420, height: 720 })
  await page.setContent(`<main><div><header data-window-drag><div id="mount"></div><div data-conversation-tabs><button role="tab" id="chat">对话</button></div></header></div><section data-conversation-content data-conversation-session="fixture"><div data-conversation-scroll style="height:360px;overflow:auto"><div id="views"><div data-chat-flow></div></div></div></section></main>`)

  const modules = {
    react: join(dirname(resolveFromReactDom('react/package.json')), 'index.js'),
    'react-dom': join(reactDomRoot, 'index.js'),
    'react-dom/client': join(reactDomRoot, 'client.js'),
    scheduler: join(dirname(resolveFromReactDom('scheduler/package.json')), 'index.js'),
    './cjs/react.production.js': join(dirname(resolveFromReactDom('react/package.json')), 'cjs/react.production.js'),
    './cjs/react-dom.production.js': join(reactDomRoot, 'cjs/react-dom.production.js'),
    './cjs/react-dom-client.production.js': join(reactDomRoot, 'cjs/react-dom-client.production.js'),
    './cjs/scheduler.production.js': join(dirname(resolveFromReactDom('scheduler/package.json')), 'cjs/scheduler.production.js'),
  }
  const factories = Object.entries(modules).map(([id, path]) => `${JSON.stringify(id)}:function(module,exports,require){${readFileSync(path, 'utf8')}\n}`)
  await page.addScriptTag({ content: `(()=>{globalThis.process={env:{NODE_ENV:'production'}};const modules={${factories.join(',')}};const cache={};window.fixtureRequire=function require(id){if(cache[id])return cache[id].exports;const m={exports:{}};cache[id]=m;modules[id](m,m.exports,require);return m.exports}})()` })
  await page.evaluate(() => {
    const React = window.fixtureRequire('react')
    const root = window.fixtureRequire('react-dom/client').createRoot(document.querySelector('#mount'))
    const requests = []
    window.fixtureRequests = requests
    window.__ModuleLoader__ = { load({ factory }) {
      factory(window.fixtureRequire).apply({
        effect: fn => fn(),
        locale: { register() {} },
        uiConversation: { userText: { createEvaluator: () => () => [] } },
        sessions: { binding: () => ({ session: { loadThrough: async seq => {
          window.fixtureJump = seq
          const flow = document.querySelector('[data-chat-flow]')
          flow.innerHTML = '<div style="height:550px"></div><div hidden="until-found" data-chat-node-key="13:input-messageold" data-chat-anchor-key="13:input-messageold">旧消息 JDBC</div><div style="height:550px"></div>'
          const row = flow.querySelector('[data-chat-node-key]')
          row.addEventListener('beforematch', event => event.currentTarget.removeAttribute('hidden'))
          row.removeAttribute('hidden')
        } } }) },
        remote: { session: { page: async params => {
          requests.push(params)
          const older = params.beforeSeq !== undefined
          return { ok: true, value: { cursor: 205, hasMore: !older, records: [{ event: {
            type: 'user/message', surfaceOp: 'append', seq: older ? 3 : 180, time: 0,
            data: { id: 'old', source: { kind: 'user' }, content: [{ type: 'text', text: '旧消息 JDBC' }] },
          } }] } }
        } } },
        slots: { inject: (_name, fn) => fn(), register(options, Component) {
          const props = options.inject('fixture')
          root.render(React.createElement(Component, {
            sessionId: 'fixture', useAccess: () => true,
            useSession: select => select({ subagent: null }),
            t: (key, params) => ({ title: '会话内搜索', placeholder: '搜索当前会话的消息', prompt: '输入关键词', searching: '正在搜索历史消息…', count: `{count} 条匹配消息`, results: '搜索结果', filters: '消息类型筛选', all: '全部', user: '我的消息', assistant: 'AI 回复', more: '显示更多结果', close: '关闭', retry: '重试', jumping: '正在定位…', jumpError: '无法定位' }[key] ?? String(key)).replace('{count}', String(params?.count ?? '')),
            ...props,
          }))
        } },
      })
    } }
  })

  await page.addScriptTag({ path: join(root, '..', 'lib/client.js') })
  await page.waitForSelector('button[aria-haspopup="dialog"]')
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', altKey: true, metaKey: true, cancelable: true })))
  await page.waitForSelector('dialog[open] input:focus')
  await page.type('dialog input', 'jdbc')
  await page.waitForSelector('dialog mark')
  assert.equal(await page.$eval('dialog mark', mark => mark.textContent), 'JDBC')
  await page.click('button.dsh-csearch-filter:nth-of-type(2)')
  assert.equal(await page.$$eval('.dsh-csearch-hit', hits => hits.length), 2)
  await page.keyboard.press('ArrowDown')
  assert.equal(await page.$eval('.dsh-csearch-hit.active', hit => hit.getAttribute('aria-current')), 'true')
  await page.click('.dsh-csearch-hit')
  await page.waitForFunction(() => !document.querySelector('dialog[open]'), { timeout: 5000 })
  assert.equal(await page.$eval('[data-chat-node-key]', row => row.classList.contains('dsh-csearch-target')), true)
  assert.deepEqual(await page.evaluate(() => ({ requests: window.fixtureRequests.map(request => request.beforeSeq ?? null), jump: window.fixtureJump, open: Boolean(document.querySelector('dialog[open]')) })), { requests: [null, 180], jump: 180, open: false })
  assert.deepEqual(errors, [])
  console.log('UI smoke passed: shortcut, filter, keyboard navigation, old history, jump highlight')
} finally {
  await browser.close()
}
