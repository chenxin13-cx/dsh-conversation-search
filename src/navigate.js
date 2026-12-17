const CONTENT = '[data-conversation-content][data-conversation-session]'
const SCROLLER = '[data-conversation-scroll]'
const FEEDBACK_CLASS = 'dsh-csearch-target'

function sameConversation(trigger, sessionId) {
  const selector = `${CONTENT}[data-conversation-session="${CSS.escape(sessionId)}"]`
  // Slot wrappers can sit between the header and its conversation frame.
  for (let root = trigger.closest('header[data-window-drag]'); root && root !== document.body; root = root.parentElement) {
    const content = root.querySelector(selector)
    if (content) return { root, content }
  }
  return null
}

function visibleRow(rows) {
  return rows.find(row => !row.closest('[hidden]') && row.getBoundingClientRect().height > 0)
}

function showRow(row) {
  for (let element = row; element; element = element.parentElement?.closest('[hidden="until-found"]')) {
    if (element.getAttribute('hidden') === 'until-found') element.dispatchEvent(new Event('beforematch'))
  }
}

function nextFrame() {
  return new Promise(resolve => requestAnimationFrame(resolve))
}

/** Open the chat view, load the target history window and reveal the exact chat node. */
export async function findMessage(trigger, sessionId, hit, loadThrough, signal) {
  const scope = sameConversation(trigger, sessionId)
  const scroller = scope?.content.querySelector(SCROLLER)
  if (!scroller) return null
  if (!scroller.querySelector('[data-chat-flow]')) {
    // Chat is the first fixed tab in the conversation header.
    const tab = scope.root.querySelector('[data-conversation-tabs] [role="tab"]')
    tab?.click()
  }
  await loadThrough(hit.seq)
  const selector = `[data-chat-node-key="${CSS.escape(hit.key)}"]`
  const deadline = performance.now() + 1800
  do {
    await nextFrame()
    if (signal.aborted || !trigger.isConnected || !scroller.isConnected) return null
    const rows = [...scroller.querySelectorAll(selector)]
    const preferred = rows.filter(row => row.getAttribute('data-chat-anchor-key') === hit.key)
    const candidates = preferred.length ? preferred : rows
    const row = visibleRow(candidates)
    if (row) return row
    for (const hidden of candidates) showRow(hidden)
  } while (performance.now() < deadline)
  return null
}

/** Move the chat scroller to the message and briefly highlight its row. */
export function showMessage(row) {
  const scroller = row.closest(SCROLLER)
  if (!scroller) return
  // A folded step can own a nested scrollport. Reveal the row there before aligning the main scrollport.
  row.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' })
  const area = scroller.getBoundingClientRect()
  const box = row.getBoundingClientRect()
  const inset = Math.min(100, Math.round(area.height * 0.2))
  scroller.scrollTop += box.top - area.top - inset
  row.classList.add(FEEDBACK_CLASS)
  window.setTimeout(() => row.classList.remove(FEEDBACK_CLASS), 2200)
}
