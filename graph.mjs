import { compileTree, compileArchitecture } from './.cache/graphs.js'

function union(before, after, changes, key) {
  const items = new Map(
    [...before[key], ...after[key]].map((item) => [item.id, { ...item }]),
  )
  for (const change of changes.filter((c) => c.collection === key)) {
    for (const id of [...change.before, ...change.after]) {
      const item = items.get(id)
      if (item)
        item.change =
          change.status === 'added' || change.status === 'removed'
            ? change.status
            : 'modified'
    }
  }
  return [...items.values()]
}
export function reviewGraph(before, after, changes) {
  return {
    schema: after.schema,
    entities: union(before, after, changes, 'entities'),
    relationships: union(before, after, changes, 'relationships'),
  }
}
const short = (s, n = 42) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
function detail(item) {
  const d = item.data ?? {}
  if (d.value != null) return `${d.value} lines`
  if (typeof d.type === 'string') return d.type
  if (d.runsOn) return d.runsOn.join(', ')
  return d.signature ?? item.kind
}
const meta = {
  title: 'Projection',
  output: 'projection.html',
  quality_profile: 'standard',
}
function tree(root, children) {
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
function architecture(nodes, edges) {
  const types = {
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
// Each page keeps real IDs, with a separate edge ID for repeated references.
export function pages(graph) {
  const { entities, relationships, schema } = graph
  const byId = new Map(entities.map((x) => [x.id, x]))
  const result = []
  const node = (x) => ({
    id: x.id,
    label: short(x.label),
    sublabel: short(detail(x)),
    change: x.change,
  })
  const contained = new Set(
    relationships.filter((r) => r.kind === 'contains').map((r) => r.to),
  )
  const roots = entities.filter((e) => !contained.has(e.id))
  if (schema === 'dag/v0' && entities.length)
    result.push({
      label: 'Workflow',
      items: [...entities, ...relationships],
      draw: () => architecture(entities, relationships),
    })
  if (['treemap/v0', 'database/v0'].includes(schema) && roots.length) {
    result.push({
      label: 'Overview',
      items: roots,
      draw: () =>
        tree(
          {
            id: '@overview',
            label:
              schema === 'treemap/v0' ? 'Source files' : 'Types and exports',
          },
          roots.map((x) => {
            const members = relationships.filter(
              (r) => r.from === x.id && r.kind === 'contains',
            )
            return { ...node(x), sublabel: `${members.length} direct members` }
          }),
        ),
    })
  }
  for (const owner of entities) {
    const edges = relationships.filter((r) => r.from === owner.id)
    if (!edges.length && contained.has(owner.id)) continue
    if (schema === 'dag/v0' && !edges.length) continue
    const items = [owner, ...edges, ...edges.map((e) => byId.get(e.to))]
    const label = schema === 'treemap/v0' ? owner.id : owner.label
    const children = edges.map((edge) => {
      const target = byId.get(edge.to)
      const row = node(target)
      if (edge.kind !== 'contains')
        row.sublabel = short(
          `${edge.kind} · ${edge.data?.columns?.join(', ') || detail(target)}`,
        )
      return { ...row, id: edge.id, change: edge.change ?? row.change }
    })
    result.push({
      label,
      items,
      owner,
      edges,
      draw() {
        if (
          schema === 'architecture/v0' &&
          edges.some((edge) => edge.kind !== 'contains') &&
          edges.length <= 6 &&
          new Set(items.filter((x) => !x.from).map((x) => x.id)).size ===
            edges.length + 1
        ) {
          try {
            return architecture(
              [owner, ...edges.map((e) => byId.get(e.to))],
              edges,
            )
          } catch (error) {
            if (!error.archifyDiagnostics) throw error
          }
        }
        return tree(node(owner), children)
      },
    })
  }
  return result
}
