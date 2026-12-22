import { compileTree, compileArchitecture } from '../.cache/graphs.js'
import type { Entity, Relationship, Mark, Graph } from '../review/comparison.ts'
import type { Section, Group } from './sections.ts'

type Card = { id: string; label: string; sublabel?: string; change?: Mark }
export function drawSection(section: Section, schema: Graph['schema']): string {
  switch (section.kind) {
    case 'workflow':
      return architecture(section.graph.entities, section.graph.relationships)
    case 'overview':
      return tree(
        {
          id: '@overview',
          label: schema === 'treemap/v0' ? 'Source files' : 'Types and exports',
        },
        section.items.map((item, i) => ({
          ...node(item),
          sublabel: `${section.counts[i]} direct members`,
        })),
      )
    case 'group':
      return neighborhood(section, schema)
  }
}
function neighborhood({ owner, links }: Group, schema: Graph['schema']) {
  const nodes = [owner, ...links.map((link) => link.target)]
  const smallGraph =
    links.length <= 6 &&
    new Set(nodes.map((item) => item.id)).size === nodes.length
  if (
    schema === 'architecture/v0' &&
    smallGraph &&
    links.some((link) => link.edge.kind !== 'contains')
  ) {
    try {
      return architecture(
        nodes,
        links.map((link) => link.edge),
      )
    } catch (error) {
      if (!(error instanceof Error && 'archifyDiagnostics' in error))
        throw error
    }
  }
  return tree(
    node(owner),
    links.map(({ target, edge }) => {
      const row = node(target),
        columns = edge.data?.columns
      if (edge.kind !== 'contains')
        row.sublabel = short(
          `${edge.kind} · ${Array.isArray(columns) ? columns.join(', ') : detail(target)}`,
        )
      return { ...row, id: edge.id, change: edge.change ?? row.change }
    }),
  )
}
function node(item: Entity) {
  return {
    id: item.id,
    label: short(item.label),
    sublabel: short(detail(item)),
    change: item.change,
  }
}
const short = (s: string, n = 42) =>
  s.length > n ? s.slice(0, n - 1) + '…' : s
function detail(item: Entity) {
  const d = item.data ?? {}
  if (d.value != null) return `${d.value} lines`
  if (typeof d.type === 'string') return d.type
  if (Array.isArray(d.runsOn)) return d.runsOn.join(', ')
  return typeof d.signature === 'string' ? d.signature : item.kind
}
const meta = {
  title: 'Projection',
  output: 'projection.html',
  quality_profile: 'standard',
}
function tree(root: Card, children: Card[]) {
  const nodes = [
    root,
    ...children.map((child) => ({ ...child, parent: root.id })),
  ]
  return compileTree(
    {
      schema_version: 1,
      diagram_type: 'tree',
      layout: { direction: 'right' },
      meta,
      nodes,
    },
    { discoverFixes: false },
  ).renderSvg()
}
function architecture(nodes: Entity[], edges: Relationship[]) {
  const types: Record<string, string> = {
    job: 'backend',
    trigger: 'external',
    crate: 'frontend',
    request: 'frontend',
    event: 'messagebus',
    contract: 'database',
    module: 'cloud',
  }
  const components = nodes.map((x) => ({
    id: x.id,
    type: types[x.kind] ?? 'backend',
    label: short(x.label, 24),
    sublabel: short(detail(x), 22),
    change: x.change,
  }))
  const connections = edges.map(({ from, to, id, change, kind }) => ({
    id,
    from,
    to,
    change,
    variant: kind === 'precedes' ? 'emphasis' : 'default',
  }))
  const plan = compileArchitecture(
    {
      schema_version: 1,
      diagram_type: 'architecture',
      meta,
      layout: { mode: 'auto' },
      components,
      connections,
    },
    { discoverFixes: false },
  )
  plan.validateArchitecture()
  return plan.renderSvg()
}
