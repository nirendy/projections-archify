import {
  compileTree,
  compileArchitecture,
  compileClass,
} from '../.cache/graphs.js'
import type { Entity, Mark, Graph } from '../review/comparison.ts'
import type { Section, Group, View } from './sections.ts'

type Card = { id: string; label: string; sublabel?: string; change?: Mark }
export type Drawing = { svg: string; members: Map<string, string[]> }
export function drawSection(section: Section, whole: Graph): Drawing {
  const members = new Map<string, string[]>()
  if (section.kind === 'group') return { svg: group(section), members }
  const { graph } = section
  if (graph.schema !== 'treemap/v0')
    try {
      if (graph.schema === 'database/v0') return classes(graph, members)
      const svg = architecture(graph)
      if (svg) return { svg, members }
    } catch (error) {
      if (!(error instanceof Error && 'archifyDiagnostics' in error))
        throw error
    }
  return { svg: hierarchy(section, whole), members }
}
function group({ owner, links }: Group) {
  return tree(
    node(owner),
    links.map(({ target, edge }) => {
      const row = node(target),
        columns = edge.data?.columns
      if (edge.kind !== 'contains')
        row.sublabel = short(
          `${edge.kind} · ${Array.isArray(columns) ? columns.join(', ') : detail(target)}`,
        )
      return {
        ...row,
        id: edge.id,
        parent: owner.id,
        change: edge.change ?? row.change,
      }
    }),
  )
}
function hierarchy({ label, graph }: View, whole: Graph) {
  const parent = new Map<string, string>()
  for (const edge of whole.relationships)
    if (edge.kind === 'contains') parent.set(edge.to, edge.from)
  const totals = new Map<string, number>()
  for (const item of whole.entities)
    if (typeof item.data?.value === 'number' && item.change !== 'removed')
      for (let id: string | undefined = item.id; id; id = parent.get(id))
        totals.set(id, (totals.get(id) ?? 0) + item.data.value)
  const sum = whole.entities
    .filter((item) => !parent.has(item.id))
    .reduce((n, item) => n + (totals.get(item.id) ?? 0), 0)
  return tree(
    { id: '@root', label },
    graph.entities.map((item) => {
      const total = totals.get(item.id)
      return {
        ...node(item),
        parent: parent.get(item.id) ?? '@root',
        ...(total != null &&
          sum > 0 && {
            sublabel: `${total} lines · ${Math.round((100 * total) / sum)}%${delta(item)}`,
          }),
      }
    }),
  )
}
function delta(item: Entity) {
  const now = item.data?.value,
    was = item.was?.value
  if (typeof now !== 'number' || typeof was !== 'number' || now === was)
    return ''
  return ` · ${now > was ? '+' : ''}${now - was}`
}
function node(item: Entity): Card {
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
function tree(root: Card, nodes: (Card & { parent: string })[]) {
  return compileTree(
    {
      schema_version: 1,
      diagram_type: 'tree',
      layout: { direction: 'right' },
      meta,
      nodes: [root, ...nodes],
    },
    { discoverFixes: false },
  ).renderSvg()
}
function classes(graph: Graph, members: Map<string, string[]>) {
  const owner = new Map<string, string>()
  for (const edge of graph.relationships)
    if (edge.kind === 'contains') {
      owner.set(edge.to, edge.from)
      members.set(edge.from, [...(members.get(edge.from) ?? []), edge.to])
    }
  const find = new Map(graph.entities.map((item) => [item.id, item]))
  const types = graph.entities
    .filter((item) => !owner.has(item.id))
    .map((item) => ({
      id: item.id,
      label: item.label,
      kind: 'record',
      change: item.change,
      attributes: (members.get(item.id) ?? [])
        .flatMap((id) => find.get(id) ?? [])
        .map((field) => {
          const type = field.data?.type,
            was = field.was?.type
          return {
            name: field.label,
            change: field.change,
            ...(typeof type === 'string' && { type }),
            ...(typeof was === 'string' &&
              typeof type === 'string' &&
              was !== type && { previousType: was }),
          }
        }),
    }))
  const relationships = graph.relationships
    .filter((edge) => edge.kind !== 'contains')
    .map((edge) => ({
      id: edge.id,
      from: owner.get(edge.from) ?? edge.from,
      to: owner.get(edge.to) ?? edge.to,
      kind: 'association',
      label: Array.isArray(edge.data?.columns)
        ? edge.data.columns.join(', ')
        : edge.kind,
      change: edge.change,
    }))
    .filter((edge) => edge.from !== edge.to)
  const plan = compileClass(
    {
      schema_version: 1,
      diagram_type: 'class',
      meta,
      types,
      relationships,
    },
    { discoverFixes: false },
  )
  plan.validateClassDiagram()
  return { svg: plan.renderSvg(), members }
}
function architecture({ entities, relationships }: Graph) {
  const types: Record<string, string> = {
    job: 'backend',
    trigger: 'external',
    crate: 'frontend',
    request: 'frontend',
    event: 'messagebus',
    contract: 'database',
    module: 'cloud',
  }
  const wraps = new Map<string, string[]>()
  for (const edge of relationships)
    if (edge.kind === 'contains')
      wraps.set(edge.from, [...(wraps.get(edge.from) ?? []), edge.to])
  const frame = (item: Entity) =>
    wraps.get(item.id)?.every((id) => !wraps.has(id)) &&
    relationships.every(
      (edge) =>
        edge.kind === 'contains' ||
        (edge.from !== item.id && edge.to !== item.id),
    )
  const frames = entities.filter(frame)
  const boxed = new Set(frames.map((item) => item.id))
  const components = entities
    .filter((item) => !boxed.has(item.id))
    .map((x) => ({
      id: x.id,
      type: types[x.kind] ?? 'backend',
      label: short(x.label, 24),
      sublabel: short(detail(x), 22),
      change: x.change,
    }))
  const connections = relationships
    .filter((edge) => !boxed.has(edge.from))
    .map(({ from, to, id, change, kind }) => ({
      id,
      from,
      to,
      change,
      variant: kind === 'precedes' ? 'emphasis' : 'default',
    }))
  const input = {
    schema_version: 1,
    diagram_type: 'architecture',
    meta,
    layout: { mode: 'auto' },
    components,
    connections,
    boundaries: frames.map((item) => ({
      kind: 'region',
      label: item.label,
      wraps: wraps.get(item.id),
      change: item.change,
    })),
  }
  const plan =
    compileArchitecture(input, {
      discoverFixes: false,
      placementStrategy: 'ordered-banks',
    }) ?? compileArchitecture(input, { discoverFixes: false })
  plan?.validateArchitecture()
  return plan?.renderSvg()
}
