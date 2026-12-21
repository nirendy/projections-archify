import { compare } from './compare.mjs'
import {
  connectRenderer,
  applyEnvironment,
  afterPaint,
} from '@githubnext/projections-sdk/renderer'
import DOMPurify from 'dompurify'
import { renderSequence } from './.cache/sequence.js'
import { sequence } from './adapter.mjs'
import './.cache/archify.css'
import './style.css'

const root = document.createElement('main')
root.dataset.projectionsContent = ''
document.body.replaceChildren(root)
let doc, current, selected, cancel
function environment(payload) {
  applyEnvironment(payload)
  document.documentElement.dataset.theme = payload.theme.colorMode
  for (const el of root.querySelectorAll('[data-entity-id]')) {
    el.setAttribute('tabindex', payload.selectable === false ? '-1' : '0')
    el.setAttribute('role', payload.selectable === false ? 'img' : 'button')
  }
}
function select(id) {
  selected = id
  for (const item of root.querySelectorAll('[data-entity-id]')) {
    item.setAttribute('aria-pressed', String(item.dataset.entityId === id))
  }
}
function paint(progress) {
  const graph =
    doc.mode === 'extraction'
      ? doc.extraction
      : progress < 0.5
        ? doc.before
        : doc.after
  if (graph !== current) {
    root.replaceChildren()
    const diff =
      doc.comparisonMode === 'diff'
        ? compare({
            before: { extraction: doc.before },
            after: { extraction: doc.after },
            comparison: doc.comparison,
          })
        : null
    const diagram = diff?.changes ?? sequence(graph)
    if (!diagram.messages.length)
      root.textContent = 'No messages in this revision.'
    else {
      const svg = renderSequence(diagram, { discoverFixes: false })
      root.innerHTML = DOMPurify.sanitize(svg, {
        USE_PROFILES: { svg: true, svgFilters: true },
        FORBID_TAGS: ['style', 'image', 'a', 'use'],
      })
      for (const item of root.querySelectorAll(
        '[data-node-id],[data-edge-id]',
      )) {
        item.dataset.entityId = item.dataset.nodeId ?? item.dataset.edgeId
        item
          .querySelector(item.dataset.nodeId ? 'rect:not(.c-mask)' : 'path')
          ?.setAttribute('data-projections-edge', '')
        if (item.dataset.edgeLabel)
          item.setAttribute('aria-label', item.dataset.edgeLabel)
      }
      environment(doc)
      select(selected)
    }
    current = graph
    client.drawn({
      items: diagram.participants.length + diagram.messages.length,
      changes: diff?.rows.length ?? 0,
    })
  }
  cancel?.()
  cancel = afterPaint(() => client.rendered(progress))
}
const client = connectRenderer(
  {
    init(payload) {
      doc = payload
      current = null
      environment(payload)
      paint(1)
    },
    environment,
    progress({ progress }) {
      paint(progress)
    },
    select({ id }) {
      select(id)
    },
  },
  {
    capabilities: {
      comparisonModes: ['diff', 'side-by-side', 'swipe'],
      changeHighlighting: 'none',
    },
  },
)
function activate(event) {
  if (document.documentElement.dataset.selectable === 'false') return
  const id = event.target.closest('[data-entity-id]')?.dataset.entityId ?? null
  select(id === selected ? null : id)
  client.select(selected)
}
root.addEventListener('click', activate)
root.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    activate(e)
  }
})
client.observeHeight(document.body)
