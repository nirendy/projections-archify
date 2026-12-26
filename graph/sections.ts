import type { Graph, Entity, Relationship, Item } from '../review/comparison.ts'

export function containment({ entities, relationships }: Graph) {
  const removed = new Set(
    entities.filter((item) => item.change === 'removed').map((item) => item.id),
  )
  const parent = new Map<string, string>()
  for (const edge of relationships)
    if (
      edge.kind === 'contains' &&
      (edge.change !== 'removed' || removed.has(edge.to))
    )
      parent.set(edge.to, edge.from)
  for (const id of parent.keys()) {
    const seen = new Set([id])
    for (let up = parent.get(id); up; up = parent.get(up)) {
      if (seen.has(up)) {
        parent.delete(id)
        break
      }
      seen.add(up)
    }
  }
  const children = new Map<string, string[]>()
  for (const [child, owner] of parent)
    children.set(owner, [...(children.get(owner) ?? []), child])
  return { parent, children }
}

export function sections(graph: Graph): Section[] {
  const { entities, relationships, schema } = graph
  const targets = new Map(entities.map((item) => [item.id, item]))
  const { parent, children } = containment(graph)
  const outgoing = new Map<string, Link[]>()
  for (const edge of relationships) {
    const target = targets.get(edge.to)
    if (!target) throw Error(`Unknown destination: ${edge.to}`)
    const links = outgoing.get(edge.from) ?? []
    links.push({ edge, target })
    outgoing.set(edge.from, links)
  }
  const groups: Group[] = []
  for (const owner of entities) {
    const links = outgoing.get(owner.id) ?? []
    if (!links.length && (parent.has(owner.id) || schema === 'dag/v0')) continue
    groups.push({
      kind: 'group',
      owner,
      links,
      items: [owner, ...links.flatMap(({ edge, target }) => [edge, target])],
    })
  }
  if (
    !entities.length ||
    (schema === 'database/v0' &&
      groups.some((g) => g.owner.data?.role === 'command'))
  )
    return groups
  const root = (id: string): string => {
    const up = parent.get(id)
    return up && schema === 'database/v0' ? root(up) : id
  }
  function view(label: string, focal: Iterable<string>): View {
    const core = new Set(
      schema === 'treemap/v0'
        ? focal
        : [...focal].flatMap((id) => [id, ...(children.get(id) ?? [])]),
    )
    const ids = new Set(core)
    for (const edge of relationships)
      if (
        edge.kind !== 'contains' &&
        (core.has(edge.from) || core.has(edge.to))
      )
        ids.add(edge.from).add(edge.to)
    for (const id of ids)
      for (let up = parent.get(id); up; up = parent.get(up)) ids.add(up)
    const subgraph = {
      schema,
      entities: entities.filter((item) => ids.has(item.id)),
      relationships: relationships.filter(
        (edge) => ids.has(edge.from) && ids.has(edge.to),
      ),
    }
    return {
      kind: 'graph',
      label,
      graph: subgraph,
      items: [...subgraph.entities, ...subgraph.relationships],
    }
  }
  const changed = [
    ...entities.filter((item) => item.change).map((item) => item.id),
    ...relationships
      .filter((edge) => edge.change)
      .flatMap((edge) =>
        edge.kind === 'contains' ? [edge.to] : [edge.from, edge.to],
      ),
  ]
  const main = changed.length
    ? view('Changes', new Set(changed.map(root)))
    : view(
        'Overview',
        entities
          .filter((item) => schema !== 'treemap/v0' || children.has(item.id))
          .map((item) => item.id),
      )
  if (schema === 'treemap/v0') return [main, ...groups]
  return [main, ...groups.map((g) => view(g.owner.label, [g.owner.id]))]
}

export type Link = { edge: Relationship; target: Entity }
export type Group = {
  kind: 'group'
  owner: Entity
  links: Link[]
  items: Item[]
}
export type View = {
  kind: 'graph'
  label: string
  graph: Graph
  items: Item[]
}
export type Section = Group | View
