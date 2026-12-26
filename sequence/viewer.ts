import {
  connectRenderer,
  applyEnvironment,
  afterPaint,
} from '@githubnext/projections-sdk/renderer'
import { renderSequence } from '../.cache/sequence.js'
import { compare, sequence } from './timeline.ts'
import { drawSvg, mount } from '../review/surface.ts'
import { comparisonSchema, extraction } from '../review/comparison.ts'
import '../.cache/archify.css'
import '../review/surface.css'

function start() {
  const root = document.createElement('main')
  mount(root)
  let selected: string | null = null,
    selectable = true,
    cancel: (() => void) | undefined
  let frame: (value: number) => ReturnType<typeof sequence>
  let current: ReturnType<typeof sequence> | undefined
  const client = connectRenderer(
    {
      init(payload) {
        selected = null
        current = undefined
        environment(payload)
        if (payload.mode === 'extraction') {
          const view = sequence(extraction.parse(payload.extraction))
          frame = () => view
        } else {
          const before = extraction.parse(payload.before),
            after = extraction.parse(payload.after)
          if (payload.comparisonMode === 'diff') {
            const view = compare({
              before: { extraction: before },
              after: { extraction: after },
              comparison: comparisonSchema.parse(payload.comparison),
            }).changes
            frame = () => view
          } else {
            const first = sequence(before),
              last = sequence(after)
            frame = (value) => (value < 0.5 ? first : last)
          }
        }
        paint(1)
      },
      environment,
      progress: ({ progress }) => paint(progress),
      select: ({ id }) => select(id),
    },
    {
      capabilities: {
        comparisonModes: ['diff', 'side-by-side', 'swipe'],
        changeHighlighting: 'none',
      },
    },
  )
  client.observeHeight(document.body)
  function environment(payload: Parameters<typeof applyEnvironment>[0]) {
    applyEnvironment(payload)
    document.documentElement.dataset.theme = payload.theme.colorMode
    selectable = payload.selectable !== false
    updateControls()
  }
  function updateControls() {
    for (const el of root.querySelectorAll<SVGElement>('[data-entity-id]')) {
      el.tabIndex = selectable ? 0 : -1
      el.setAttribute('role', selectable ? 'button' : 'img')
      el.setAttribute('aria-pressed', String(el.dataset.entityId === selected))
    }
  }
  function paint(progress: number) {
    const diagram = frame(progress)
    if (diagram !== current) {
      current = diagram
      if (!diagram.messages.length)
        root.textContent = 'No messages in this revision.'
      else
        for (const item of drawSvg(
          root,
          renderSequence(diagram, { discoverFixes: false }),
        )) {
          item.dataset.entityId = item.dataset.nodeId ?? item.dataset.edgeId
          item
            .querySelector(item.dataset.nodeId ? 'rect:not(.c-mask)' : 'path')
            ?.setAttribute('data-projections-edge', '')
          if (item.dataset.edgeLabel)
            item.setAttribute('aria-label', item.dataset.edgeLabel)
        }
      updateControls()
      const items = [...diagram.participants, ...diagram.messages]
      client.drawn({
        items: items.length,
        changes: items.filter((item) => item.change).length,
      })
    }
    cancel?.()
    cancel = afterPaint(() => client.rendered(progress))
  }
  function select(id: string | null) {
    selected = id
    updateControls()
  }
  function activate(event: Event) {
    if (!selectable || !(event.target instanceof Element)) return
    const id =
      event.target.closest<HTMLElement>('[data-entity-id]')?.dataset.entityId ??
      null
    select(id === selected ? null : id)
    client.select(selected)
  }
  root.onclick = activate
  root.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      activate(e)
    }
  }
}
start()
