import {
  connectRenderer,
  applyEnvironment,
  afterPaint,
} from '@githubnext/projections-sdk/renderer'
import {
  comparisonSchema,
  extraction,
  readComparison,
  reviewGraph,
} from '../review/comparison.ts'
import type { Graph, Item, Change } from '../review/comparison.ts'
import { mount } from '../review/surface.ts'
import { explore } from './explore.ts'
import '../.cache/archify.css'
import '../review/surface.css'
import './viewer.css'

type Review =
  | { kind: 'snapshot'; after: Graph }
  | { kind: 'compare'; before: Graph; after: Graph; changes: Change[] }
type Revision = 'before' | 'changes' | 'after'
type Host = {
  drawn: (info: { items: number; changes: number }) => void
  select: (id: string | null) => void
}
const embedded = document.getElementById('comparison')
if (embedded) artifact(embedded.textContent ?? '')
else native()

function artifact(json: string) {
  const doc = readComparison(JSON.parse(json))
  document.documentElement.dataset.theme = matchMedia(
    '(prefers-color-scheme:dark)',
  ).matches
    ? 'dark'
    : 'light'
  document.title = doc.after.projection.title
  const review: Review = {
    kind: 'compare',
    before: doc.before.extraction,
    after: doc.after.extraction,
    changes: doc.comparison.changes,
  }
  const viewer = session(review, true)
  const header = element('header')
  header.append(element('h1', document.title))
  function navigate(revision: Revision) {
    for (const b of header.querySelectorAll('button'))
      b.setAttribute('aria-pressed', String(b.dataset.view === revision))
    viewer.show(revision)
  }
  function tab(key: Revision, label: string) {
    const button = element('button', label)
    button.dataset.view = key
    button.onclick = () => navigate(key)
    header.append(button)
  }
  tab('before', 'Before')
  tab('changes', `Changes · ${review.changes.length}`)
  tab('after', 'After')
  viewer.container.prepend(header)
  mount(viewer.container)
  navigate('changes')
}
function native() {
  let viewer: ReturnType<typeof session> | undefined
  let mode: 'after' | 'changes' | 'split' = 'after'
  let cancel: (() => void) | undefined
  function paint(value: number) {
    viewer?.show(mode === 'split' ? (value < 0.5 ? 'before' : 'after') : mode)
    cancel?.()
    cancel = afterPaint(() => client.rendered(value))
  }
  function environment(payload: Parameters<typeof applyEnvironment>[0]) {
    applyEnvironment(payload)
    document.documentElement.dataset.theme = payload.theme.colorMode
    viewer?.setSelectable(payload.selectable !== false)
  }
  const client = connectRenderer(
    {
      init(payload) {
        viewer?.container.remove()
        const review: Review =
          payload.mode === 'extraction'
            ? { kind: 'snapshot', after: extraction.parse(payload.extraction) }
            : {
                kind: 'compare',
                before: extraction.parse(payload.before),
                after: extraction.parse(payload.after),
                changes: comparisonSchema.parse(payload.comparison).changes,
              }
        mode =
          payload.mode === 'extraction'
            ? 'after'
            : payload.comparisonMode === 'diff'
              ? 'changes'
              : 'split'
        viewer = session(review, payload.selectable !== false, client)
        mount(viewer.container)
        environment(payload)
        paint(1)
      },
      environment,
      progress: ({ progress }) => paint(progress),
      select: ({ id }) => viewer?.select(id),
    },
    {
      capabilities: {
        comparisonModes: ['diff', 'side-by-side', 'swipe'],
        changeHighlighting: 'none',
      },
    },
  )
  client.observeHeight(document.body)
}
function session(review: Review, selectable: boolean, host?: Host) {
  const container = element('article'),
    nav = element('nav'),
    panel = element('main'),
    info = element('details'),
    caption = element('summary'),
    fields = element('pre')
  info.append(caption, fields)
  container.append(nav, panel, info)
  const pick = element('select')
  pick.setAttribute('aria-label', 'Diagram section')
  let active: ReturnType<typeof explore> | undefined
  let revision: Revision | undefined,
    selected: string | null = null,
    index = 0
  function show(key: Revision) {
    if (key === revision) return
    const last = active?.labels[index]
    const graph =
      review.kind === 'snapshot'
        ? review.after
        : key === 'changes'
          ? reviewGraph(review.before, review.after, review.changes)
          : review[key]
    active = explore(graph)
    revision = key
    nav.replaceChildren()
    panel.replaceChildren()
    pick.replaceChildren()
    clear()
    if (!active.labels.length) {
      panel.textContent = 'No entries in this revision.'
      host?.drawn({ items: 0, changes: 0 })
      return
    }
    for (const [i, label] of active.labels.entries())
      pick.add(new Option((active.changed[i] ? '● ' : '') + label, String(i)))
    pick.onchange = () => draw(Number(pick.value))
    nav.append(pick)
    if (key === 'changes')
      nav.append(changeMenu(active.items.values(), (id) => select(id, true)))
    draw(active.initial(last))
  }
  function clear() {
    selected = null
    info.open = false
    fields.textContent = ''
    caption.textContent = 'Select an item to inspect its source'
  }
  function draw(next: number) {
    if (!active || next < 0 || next >= active.labels.length) return
    clear()
    index = next
    pick.value = String(next)
    active.draw(panel, index, draw, selectable)
    panel.scrollTop = 0
    panel.scrollLeft = 0
    host?.drawn({
      items: panel.querySelectorAll('[data-entity-id]').length,
      changes: active.changed[index],
    })
  }
  function select(id: string | null, notify = false) {
    if (!active) return
    const item = id ? active.items.get(id) : undefined
    if (item) {
      const next = active.locate(item.id, index)
      if (next !== index) draw(next)
    }
    clear()
    selected = id
    let focus: Element | undefined
    for (const el of panel.querySelectorAll<HTMLElement>('[data-entity-id]')) {
      const on = Boolean(
        item &&
          [
            el.dataset.entityId,
            el.dataset.edgeId,
            el.dataset.targetId,
          ].includes(item.id),
      )
      el.setAttribute('aria-pressed', String(on))
      if (on) focus = el
    }
    if (item) {
      caption.textContent = labelOf(item)
      const find = (g: Graph) =>
        g.entities.find((x) => x.id === id) ??
        g.relationships.find((x) => x.id === id) ??
        null
      const details =
        review.kind === 'compare' && revision === 'changes' && item.change
          ? { before: find(review.before), after: find(review.after) }
          : item
      fields.textContent = JSON.stringify(details, null, 2)
      info.open = true
      focus?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    if (notify) host?.select(id)
  }
  function activate(e: Event) {
    if (!selectable || !(e.target instanceof Element)) return
    const id =
      e.target.closest<HTMLElement>('[data-entity-id]')?.dataset.entityId ??
      null
    select(id === selected ? null : id, true)
  }
  panel.onclick = activate
  panel.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      activate(e)
    }
  }
  return {
    container,
    show,
    select,
    setSelectable(enabled: boolean) {
      if (enabled !== selectable) {
        selectable = enabled
        draw(index)
      }
    },
  }
}
function labelOf(item: Item) {
  return typeof item.label === 'string'
    ? item.label
    : `${item.from} → ${item.to} · ${item.kind}`
}
function changeMenu(items: Iterable<Item>, choose: (id: string) => void) {
  const jump = element('select')
  jump.setAttribute('aria-label', 'Find a change')
  jump.add(new Option('Find a change…', ''))
  for (const item of items)
    if (item.change)
      jump.add(new Option(`${item.change} · ${labelOf(item)}`, item.id))
  jump.onchange = () => {
    if (jump.value) choose(jump.value)
    jump.value = ''
  }
  return jump.length === 1 ? element('span', 'No changes detected.') : jump
}
function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const el = document.createElement(tag)
  el.textContent = text
  return el
}
