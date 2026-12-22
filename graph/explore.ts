import { sections } from './sections.ts'
import { commands } from './commands.ts'
import { commandView } from './command-view.ts'
import { drawSection } from './diagram.ts'
import { drawSvg } from '../review/surface.ts'
import type { Graph, Item } from '../review/comparison.ts'

export function explore(graph: Graph) {
  const groups = sections(graph)
  const cli = commands(groups)
  const pages = cli ?? groups
  const items = new Map<string, Item>(
    [...graph.entities, ...graph.relationships].map((x) => [x.id, x]),
  )
  const labels = pages.map((page) =>
    page.kind === 'overview'
      ? 'Overview'
      : page.kind === 'workflow'
        ? 'Workflow'
        : graph.schema === 'treemap/v0'
          ? page.owner.id
          : page.owner.label,
  )
  const changed = pages.map(
    (page) => page.items.filter((item) => item.change).length,
  )
  function initial(last: string | undefined) {
    const indices = [
      last ? labels.indexOf(last) : -1,
      changed.findIndex((n) => n > 0),
      pages.findIndex(
        (p) =>
          p.kind === 'group' &&
          p.owner.kind === 'module' &&
          p.items.some((x) => x.kind === 'request'),
      ),
      pages.findIndex((p) => p.items.length > 1),
    ]
    return indices.find((i) => i >= 0) ?? 0
  }
  function locate(id: string, current: number) {
    const owner = cli?.findIndex((p) => p.owner.id === id) ?? -1
    if (owner >= 0) return owner
    if (pages[current]?.items.some((item) => item.id === id)) return current
    return pages.findIndex((p) => p.items.some((item) => item.id === id))
  }
  function draw(
    panel: HTMLElement,
    index: number,
    open: (index: number) => void,
    selectable: boolean,
  ) {
    const page = pages[index]
    if (!page) return
    if (cli) {
      panel.replaceChildren(commandView(cli[index], cli, open, selectable))
      return
    }
    const ids = new Set(page.items.map((item) => item.id))
    const links = new Map(
      page.kind === 'group'
        ? page.links.map(({ edge }) => [edge.id, edge])
        : [],
    )
    for (const el of drawSvg(panel, drawSection(page, graph.schema))) {
      const id = el.dataset.nodeId ?? el.dataset.edgeId
      if (!id || !ids.has(id)) continue
      const edge = links.get(id)
      el.dataset.entityId = edge?.kind === 'contains' ? edge.to : id
      if (edge) el.dataset.targetId = edge.to
      el.setAttribute('role', selectable ? 'button' : 'img')
      el.tabIndex = selectable ? 0 : -1
    }
    panel
      .querySelectorAll('[data-tree-toggle],[data-tree-expand-all]')
      .forEach((el) => el.remove())
    const drawing = panel.querySelector('svg')
    if (drawing) {
      const { width, height } = drawing.viewBox.baseVal
      drawing.style.maxWidth = `${Math.round(width * Math.max(1, Math.min(1.6, 580 / height)))}px`
    }
  }
  return { labels, changed, items, initial, locate, draw }
}
