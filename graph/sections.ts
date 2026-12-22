import type { Graph, Entity, Relationship, Item } from '../review/comparison.ts'

export function sections(graph: Graph): Section[] {
  const { entities, relationships, schema } = graph
  const targets = new Map(entities.map((item) => [item.id, item]))
  const contained = new Set<string>()
  const outgoing = new Map<string, Link[]>()
  for (const edge of relationships) {
    const target = targets.get(edge.to)
    if (!target) throw Error(`Unknown destination: ${edge.to}`)
    if (edge.kind === 'contains') contained.add(edge.to)
    const links = outgoing.get(edge.from) ?? []
    links.push({ edge, target })
    outgoing.set(edge.from, links)
  }
  const groups: Group[] = []
  for (const owner of entities) {
    const links = outgoing.get(owner.id) ?? []
    if (!links.length && (contained.has(owner.id) || schema === 'dag/v0'))
      continue
    groups.push({
      kind: 'group',
      owner,
      links,
      items: [owner, ...links.flatMap(({ edge, target }) => [edge, target])],
    })
  }
  if (schema === 'dag/v0' && entities.length)
    return [
      { kind: 'workflow', items: [...entities, ...relationships], graph },
      ...groups,
    ]
  if (
    schema === 'database/v0' &&
    groups.some((g) => g.owner.data?.role === 'command')
  )
    return groups
  if (schema !== 'treemap/v0' && schema !== 'database/v0') return groups
  const roots = entities.filter((item) => !contained.has(item.id))
  if (!roots.length) return groups
  return [
    {
      kind: 'overview',
      items: roots,
      counts: roots.map(
        (root) =>
          outgoing.get(root.id)?.filter((link) => link.edge.kind === 'contains')
            .length ?? 0,
      ),
    },
    ...groups,
  ]
}

export type Link = { edge: Relationship; target: Entity }
export type Group = {
  kind: 'group'
  owner: Entity
  links: Link[]
  items: Item[]
}
export type Section =
  | Group
  | { kind: 'workflow'; graph: Graph; items: Item[] }
  | { kind: 'overview'; items: Entity[]; counts: number[] }
