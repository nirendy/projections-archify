import { commandPages, commandView } from './cli-view.mjs'
let cli
import { pages, reviewGraph } from './graph.mjs'
import {
  connectRenderer,
  applyEnvironment,
  afterPaint,
} from '@githubnext/projections-sdk/renderer'
import DOMPurify from 'dompurify'
import './.cache/archify.css'
import './style.css'
import './graph.css'

const embedded = document.getElementById('comparison')
const element = (tag, text) => {
  const el = document.createElement(tag)
  if (text != null) el.textContent = text
  return el
}
const container = element('article')
container.dataset.projectionsContent = ''
const header = element('header'),
  nav = element('nav'),
  panel = element('main'),
  info = element('details'),
  fields = element('pre'),
  caption = element('summary', 'Select a node to inspect its data')
info.append(caption, fields)
container.append(header, nav, panel, info)
// Embedded hosts can put our <style> elements in the body. Mount only into
// the SDK placeholder so the host document and its stylesheets survive.
const mount = document.getElementById('root') ?? document.body
mount.append(container)
let doc, views, client, active, key, chosen, selected, previous, cancel
function init(payload) {
  doc = payload
  const comparison = payload.mode === 'comparison'
  views = comparison
    ? {
        before: doc.before,
        changes: reviewGraph(doc.before, doc.after, doc.comparison.changes),
        after: doc.after,
      }
    : { after: payload.extraction }
  previous = null
  chosen = null
  selected = null
  if (embedded) {
    const title = element('h1', doc.projection.title)
    document.title = title.textContent
    header.append(title)
    for (const view of Object.keys(views)) {
      const button = element(
        'button',
        view === 'changes'
          ? `Changes · ${doc.comparison.changes.length}`
          : view === 'before'
            ? 'Before'
            : 'After',
      )
      button.dataset.view = view
      button.onclick = () => show(view)
      header.append(button)
    }
  } else applyEnvironment(payload)
  progress(1)
}
function progress(value) {
  const view =
    doc.mode === 'extraction'
      ? 'after'
      : doc.comparisonMode === 'diff'
        ? 'changes'
        : value < 0.5
          ? 'before'
          : 'after'
  if (previous !== views[view]) show(view)
  cancel?.()
  if (client) cancel = afterPaint(() => client.rendered(value))
}
function show(view) {
  key = view
  previous = views[view]
  active = pages(previous)
  cli = commandPages(previous, active)
  if (cli) active = cli
  nav.replaceChildren()
  panel.replaceChildren()
  info.open = false
  caption.textContent = 'Select a node to inspect its data'
  fields.textContent = ''
  for (const b of header.querySelectorAll('button'))
    b.setAttribute('aria-pressed', String(b.dataset.view === view))
  if (!active.length) {
    panel.textContent = 'No entries in this revision.'
    client?.drawn({ items: 0, changes: 0 })
    return
  }
  const pick = element('select')
  pick.setAttribute('aria-label', 'Diagram section')
  for (const [i, page] of active.entries())
    pick.add(
      new Option(
        (page.items.some((x) => x.change) ? '● ' : '') + page.label,
        i,
      ),
    )
  pick.onchange = () => draw(Number(pick.value))
  nav.append(pick)
  if (view === 'changes') {
    const changed = [...previous.entities, ...previous.relationships].filter(
      (x) => x.change,
    )
    if (!changed.length) nav.append(element('span', 'No changes detected.'))
    else {
      const jump = element('select')
      jump.setAttribute('aria-label', 'Find a change')
      jump.add(new Option('Find a change…', ''))
      for (const item of changed)
        jump.add(
          new Option(`${item.change} · ${item.label ?? item.id}`, item.id),
        )
      jump.onchange = () => {
        if (jump.value) select(jump.value, true)
        jump.value = ''
      }
      nav.append(jump)
    }
  }
  const initial = chosen
    ? active.findIndex((p) => p.label === chosen)
    : active.findIndex((p) => p.items.some((i) => i.change))
  // Start on the request module rather than a standalone version constant.
  const requests = active.findIndex(
    (page) =>
      page.owner?.kind === 'module' &&
      page.items.some((item) => item.kind === 'request'),
  )
  const connected = active.findIndex((page) => page.items.length > 1)
  draw([initial, requests, connected, 0].find((index) => index >= 0))
}
const idOf = (el) => el.dataset.nodeId ?? el.dataset.edgeId
function draw(index) {
  selected = null
  const page = active[index]
  chosen = page.label
  nav.querySelector('select').value = String(index)
  info.open = false
  caption.textContent = 'Select a node to inspect its data'
  fields.textContent = ''
  if (cli) {
    panel.replaceChildren(
      commandView(page, active, draw, doc.selectable !== false),
    )
    caption.textContent = 'Select an argument or option to inspect its source'
  } else {
    const svg = page.draw()
    panel.innerHTML = DOMPurify.sanitize(svg, {
      USE_PROFILES: { svg: true, svgFilters: true },
      FORBID_TAGS: ['style', 'image', 'a', 'use'],
    })
    panel
      .querySelectorAll('[data-tree-toggle],[data-tree-expand-all]')
      .forEach((el) => el.remove())
    for (const item of panel.querySelectorAll(
      '[data-node-id],[data-edge-id]',
    )) {
      const id = idOf(item)
      if (!page.items.some((x) => x.id === id)) continue
      const link = page.edges?.find((e) => e.id === id)
      item.dataset.entityId = link?.kind === 'contains' ? link.to : id
      item.setAttribute('tabindex', doc.selectable === false ? '-1' : '0')
      item.setAttribute('role', 'button')
    }
    // Keep narrow or shallow graphs readable without zooming a single card to fill the frame.
    const drawing = panel.querySelector('svg')
    if (drawing) {
      const { width, height } = drawing.viewBox.baseVal
      const scale = Math.max(1, Math.min(1.6, 580 / height))
      drawing.style.maxWidth = `${Math.round(width * scale)}px`
    }
  }
  panel.scrollTop = 0
  panel.scrollLeft = 0
  const drawn = panel.querySelectorAll('[data-entity-id]')
  client?.drawn({
    items: drawn.length,
    changes: page.items.filter((x) => x.change).length,
  })
}
function select(id, notify = false) {
  const ownerIndex = cli ? active.findIndex((p) => p.owner.id === id) : -1
  const pageIndex = active.findIndex((p) => p.items.some((x) => x.id === id))
  if (
    ownerIndex < 0 &&
    pageIndex >= 0 &&
    !active[Number(nav.querySelector('select').value)].items.some(
      (x) => x.id === id,
    )
  )
    draw(pageIndex)
  if (ownerIndex >= 0 && chosen !== active[ownerIndex].label) draw(ownerIndex)
  selected = id
  const find = (g) =>
    g.entities.find((x) => x.id === id) ??
    g.relationships.find((x) => x.id === id)
  const item = find(previous)
  const match = (el) =>
    el.dataset.entityId === id ||
    idOf(el) === id ||
    (item?.to === el.dataset.entityId && item?.kind === 'contains') ||
    active[Number(nav.querySelector('select').value)]?.edges?.some(
      (e) => e.id === idOf(el) && e.to === id,
    )
  let focus
  for (const el of panel.querySelectorAll('[data-entity-id]')) {
    const on = Boolean(item && match(el))
    el.setAttribute('aria-pressed', String(on))
    if (on) focus = el
  }
  if (item) {
    caption.textContent =
      item.label ?? `${item.from} → ${item.to} · ${item.kind}`
    fields.textContent = JSON.stringify(
      key === 'changes' && item.change
        ? {
            before: find(views.before) ?? null,
            after: find(views.after) ?? null,
          }
        : item,
      null,
      2,
    )
    focus?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  } else caption.textContent = 'Select a node to inspect its data'
  info.open = Boolean(item)
  if (notify) client?.select(id)
}
function activate(e) {
  if (doc.selectable === false) return
  const id = e.target.closest('[data-entity-id]')?.dataset.entityId ?? null
  select(id === selected ? null : id, true)
}
panel.onclick = activate
panel.onkeydown = (e) => {
  if (['Enter', ' '].includes(e.key)) {
    e.preventDefault()
    activate(e)
  }
}
if (embedded) {
  document.documentElement.dataset.theme = matchMedia(
    '(prefers-color-scheme: dark)',
  ).matches
    ? 'dark'
    : 'light'
  const data = JSON.parse(embedded.textContent)
  init({
    mode: 'comparison',
    comparisonMode: 'diff',
    before: data.before.extraction,
    after: data.after.extraction,
    comparison: data.comparison,
    projection: data.after.projection,
  })
} else {
  const environment = (p) => {
    applyEnvironment(p)
    document.documentElement.dataset.theme = p.theme.colorMode
  }
  client = connectRenderer(
    {
      init: (p) => {
        environment(p)
        init(p)
      },
      environment,
      progress: (p) => progress(p.progress),
      select: (p) => select(p.id),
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
