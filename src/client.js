import { createElement as h, Fragment, useEffect, useRef, useState } from 'react'
import { makeMatcher, maskChatText, searchHistory } from './search.js'
import { findMessage, showMessage } from './navigate.js'
import { dictionaries } from './locale.js'
import styles from './styles.css'

const ID = 'dsh-conversation-search'
const SLOT = 'conversation.session.header.utilities'
const DISPLAY_BATCH = 30
const EMPTY = { query: '', status: 'idle', hits: [] }
const IS_MAC = /Mac/.test(navigator.platform)
const SHORTCUT = IS_MAC ? '⌘⌥F' : 'Ctrl+Alt+F'

function Scope(props) {
  const allowed = props.useAccess('session/page')
  return allowed && h(SearchButton, { ...props, key: props.sessionId })
}

function SearchButton({ sessionId, useSession, readPage, loadThrough, mask, t }) {
  const subagent = useSession(state => state.subagent)
  const [open, setOpen] = useState(false)
  const trigger = useRef(null)

  useEffect(() => {
    const shortcut = event => {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.shiftKey || !event.altKey
          || (IS_MAC ? !event.metaKey || event.ctrlKey : !event.ctrlKey || event.metaKey)
          || event.getModifierState('AltGraph') || event.code !== 'KeyF' || !trigger.current?.getClientRects().length) return
      if (document.querySelector('dialog:modal, [role="dialog"][aria-modal="true"]')) return
      event.preventDefault()
      setOpen(true)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])

  return h(Fragment, null,
    h('button', {
      ref: trigger, type: 'button', className: 'dsh-csearch-icon-button',
      title: `${t('title')} (${SHORTCUT})`, 'aria-label': t('title'), 'aria-haspopup': 'dialog',
      onClick: () => setOpen(true),
    }, h('span', { className: 'dsh-csearch-icon', 'aria-hidden': true })),
    open && h(SearchDialog, {
      t, trigger, sessionId, subagentAddress: subagent?.address, readPage, loadThrough, mask,
      close: () => setOpen(false),
    }),
  )
}

function SearchDialog({ t, trigger, sessionId, subagentAddress, readPage, loadThrough, mask, close }) {
  const [query, setQuery] = useState('')
  const [composing, setComposing] = useState(false)
  const [result, setResult] = useState(EMPTY)
  const [visible, setVisible] = useState(DISPLAY_BATCH)
  const [retry, setRetry] = useState(0)
  const [jumping, setJumping] = useState(null)
  const [jumpFailed, setJumpFailed] = useState(false)
  const [role, setRole] = useState('all')
  const [activeIndex, setActiveIndex] = useState(0)
  const dialog = useRef(null)
  const input = useRef(null)
  const activeJump = useRef(null)
  const phrase = query.trim()
  const current = result.query === phrase && !composing ? result : EMPTY
  const filteredHits = role === 'all' ? current.hits : current.hits.filter(hit => hit.role === role)
  const busy = Boolean(phrase) && (current.status === 'loading' || current.status === 'idle')
  const date = new Intl.DateTimeFormat(t('language'), { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })

  useEffect(() => {
    const node = dialog.current
    node.showModal()
    input.current.focus()
    return () => {
      activeJump.current?.abort()
      node.close()
    }
  }, [])

  useEffect(() => {
    if (!phrase || composing) return
    const control = new AbortController()
    const address = subagentAddress ?? { kind: 'session', sessionId }
    const timer = window.setTimeout(() => {
      setResult({ query: phrase, status: 'loading', hits: [] })
      const match = makeMatcher(phrase, mask)
      const read = (page, signal) => readPage({ ...page, address }, signal)
      searchHistory(read, match, control.signal, hits => {
        if (hits.length) setResult(previous => ({ ...previous, hits: [...previous.hits, ...hits] }))
      }).then(() => {
        if (!control.signal.aborted) setResult(previous => ({ ...previous, status: 'done' }))
      }, () => {
        if (!control.signal.aborted) setResult(previous => ({ ...previous, status: 'error' }))
      })
    }, 200)
    return () => {
      window.clearTimeout(timer)
      control.abort()
    }
  }, [phrase, composing, retry, sessionId, subagentAddress, readPage, mask])

  useEffect(() => {
    setActiveIndex(index => Math.min(index, Math.max(0, filteredHits.length - 1)))
  }, [filteredHits.length, role, phrase])

  useEffect(() => {
    const handleKeyDown = event => {
      if (event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setActiveIndex(index => filteredHits.length === 0 ? 0 : (index + 1) % filteredHits.length)
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        setActiveIndex(index => filteredHits.length === 0 ? 0 : (index - 1 + filteredHits.length) % filteredHits.length)
      } else if (event.key === 'Enter' && filteredHits[activeIndex] !== undefined) {
        event.preventDefault()
        void jump(filteredHits[activeIndex])
      }
    }
    const node = input.current
    node?.addEventListener('keydown', handleKeyDown)
    return () => node?.removeEventListener('keydown', handleKeyDown)
  }, [activeIndex, filteredHits])

  async function jump(hit) {
    const button = trigger.current
    if (activeJump.current || !button) return
    const control = new AbortController()
    activeJump.current = control
    setJumpFailed(false)
    setJumping(hit.seq)
    try {
      const row = await findMessage(button, sessionId, hit, loadThrough, control.signal)
      if (control.signal.aborted) return
      if (row) {
        close()
        requestAnimationFrame(() => { if (button.isConnected && row.isConnected) showMessage(row) })
      } else {
        setJumpFailed(true)
      }
    } catch {
      if (!control.signal.aborted) setJumpFailed(true)
    } finally {
      activeJump.current = null
      if (!control.signal.aborted) setJumping(null)
    }
  }

  function changeQuery(value) {
    setQuery(value)
    setVisible(DISPLAY_BATCH)
    setJumpFailed(false)
    setActiveIndex(0)
  }

  const caption = !phrase ? t('prompt')
    : composing ? ''
    : current.status === 'error' ? t('readError')
    : busy ? t('searching')
    : filteredHits.length ? t('count', { count: filteredHits.length }) : t('empty')

  return h('dialog', {
    ref: dialog, className: 'dsh-csearch-dialog', 'aria-label': t('title'),
    onCancel: event => { event.preventDefault(); close() },
    onClick: event => { if (event.target === event.currentTarget) close() },
  }, h('div', { className: 'dsh-csearch-body' },
    h('div', { className: 'dsh-csearch-heading' },
      h('h2', null, t('title')),
      h('button', { type: 'button', className: 'dsh-csearch-button', onClick: close }, t('close')),
    ),
    h('form', {
      className: 'dsh-csearch-field', role: 'search',
      onSubmit: event => {
        event.preventDefault()
        if (!composing && current.hits[0]) void jump(current.hits[0])
      },
    },
    h('span', { className: 'dsh-csearch-icon', 'aria-hidden': true }),
    h('input', {
      ref: input, type: 'search', value: query, maxLength: 160, placeholder: t('placeholder'),
      'aria-label': t('placeholder'), autoComplete: 'off', spellCheck: false,
      onCompositionStart: () => setComposing(true),
      onCompositionEnd: event => { changeQuery(event.currentTarget.value); setComposing(false) },
      onChange: event => changeQuery(event.currentTarget.value),
    })),
    h('div', { className: 'dsh-csearch-status' },
      h('span', { role: 'status' }, caption),
      current.status === 'error' && h('button', {
        type: 'button', className: 'dsh-csearch-button',
        onClick: () => { setResult({ query: phrase, status: 'loading', hits: [] }); setRetry(value => value + 1) },
      }, t('retry')),
    ),
    h('div', { className: 'dsh-csearch-filters', role: 'group', 'aria-label': t('filters') },
      h('button', { type: 'button', className: `dsh-csearch-filter ${role === 'all' ? 'active' : ''}`, onClick: () => { setRole('all'); setActiveIndex(0) } }, t('all')),
      h('button', { type: 'button', className: `dsh-csearch-filter ${role === 'user' ? 'active' : ''}`, onClick: () => { setRole('user'); setActiveIndex(0) } }, t('user')),
      h('button', { type: 'button', className: `dsh-csearch-filter ${role === 'assistant' ? 'active' : ''}`, onClick: () => { setRole('assistant'); setActiveIndex(0) } }, t('assistant')),
    ),
    jumpFailed && h('p', { className: 'dsh-csearch-status', role: 'alert' }, t('jumpError')),
    filteredHits.length > 0 && h('ul', { className: 'dsh-csearch-results', 'aria-label': t('results') },
      ...filteredHits.slice(0, visible).map((hit, index) => h('li', { key: `${hit.seq}-${hit.role}` },
        h('button', {
          type: 'button', className: `dsh-csearch-hit ${index === activeIndex ? 'active' : ''}`, disabled: jumping !== null,
          'aria-current': index === activeIndex ? 'true' : undefined,
          onMouseEnter: () => setActiveIndex(index), onClick: () => { void jump(hit) },
        },
        h('span', { className: 'dsh-csearch-meta' },
          h('span', null, t(hit.role)),
          h('span', null, jumping === hit.seq ? t('jumping') : Number.isFinite(hit.time) ? date.format(hit.time) : ''),
        ),
        h('span', { className: 'dsh-csearch-excerpt' }, hit.before, h('mark', null, hit.match), hit.after),
        ),
      )),
      visible < filteredHits.length && h('li', { key: 'more' }, h('button', {
        type: 'button', className: 'dsh-csearch-button dsh-csearch-more', onClick: () => setVisible(n => n + DISPLAY_BATCH),
      }, t('more'))),
    ),
  ))
}

export const inject = ['slots', 'locale', 'sessions', 'remote', 'remote.session', 'uiConversation']

export function apply(ctx) {
  ctx.effect(() => {
    const node = document.createElement('style')
    node.textContent = styles
    document.head.append(node)
    return () => node.remove()
  })
  for (const [language, entries] of Object.entries(dictionaries)) {
    ctx.effect(() => ctx.locale.register(ID, language, entries))
  }
  ctx.slots.inject(SLOT, () => ctx.slots.register({
    name: SLOT,
    id: ID,
    order: -20,
    locale: ID,
    inject: sessionId => {
      const evaluator = ctx.uiConversation.userText.createEvaluator()
      return {
        async readPage(request, signal) {
          const result = await ctx.remote.session.page(request, signal)
          if (!result.ok) throw new Error('Could not read the session history')
          return result.value
        },
        loadThrough: async seq => {
          const session = ctx.sessions.binding(sessionId)?.session
          if (session) await session.loadThrough(seq)
        },
        mask: text => maskChatText(evaluator, text),
      }
    },
  }, Scope))
}
