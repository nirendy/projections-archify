import { z } from 'zod'

export function readComparison(input: unknown) {
  const { before, after, comparison } = documentSchema.parse(input)
  if (before.extraction.schema !== after.extraction.schema)
    throw Error('Cannot compare different extraction schemas')
  return { before, after, comparison }
}

export function reviewGraph(
  before: Graph,
  after: Graph,
  changes: Change[],
): Graph {
  const entities = merge(before.entities, after.entities)
  const relationships = merge(before.relationships, after.relationships)
  for (const change of changes) {
    const items = change.collection === 'entities' ? entities : relationships
    const id = change.status === 'removed' ? change.before[0] : change.after[0]
    if (change.status === 'modified' && id !== change.before[0])
      throw Error('Renamed IDs require an explicit correspondence')
    const item = items.get(id)
    if (!item) throw Error(`Unknown ${change.collection} ID: ${id}`)
    item.change = change.status
    if (change.status === 'modified')
      item.was = before[change.collection].find((x) => x.id === id)?.data
  }
  return {
    schema: after.schema,
    entities: [...entities.values()],
    relationships: [...relationships.values()],
  }
}

function merge<T extends Entity | Relationship>(before: T[], after: T[]) {
  const result = new Map<string, T>()
  for (const item of before) result.set(item.id, { ...item })
  for (const item of after) result.set(item.id, { ...item })
  return result
}
const id = z.string().min(1)
const item = { id, kind: id, data: z.looseObject({}).optional() }
const entity = z.looseObject({ ...item, label: z.string() })
const edge = z.looseObject({ ...item, from: id, to: id })
const collection = z.enum(['entities', 'relationships'])
const change = z.discriminatedUnion('status', [
  z.object({
    collection,
    status: z.literal('added'),
    before: z.tuple([]),
    after: z.tuple([id]),
  }),
  z.object({
    collection,
    status: z.literal('removed'),
    before: z.tuple([id]),
    after: z.tuple([]),
  }),
  z.object({
    collection,
    status: z.literal('modified'),
    before: z.tuple([id]),
    after: z.tuple([id]),
  }),
])
export const extraction = z
  .object({
    schema: z.enum([
      'architecture/v0',
      'database/v0',
      'dag/v0',
      'treemap/v0',
      'graph/v0',
    ]),
    entities: z.array(entity),
    relationships: z.array(edge),
  })
  .superRefine((graph, ctx) => {
    const nodes = new Set(graph.entities.map((item) => item.id))
    const links = new Set(graph.relationships.map((item) => item.id))
    if (
      nodes.size !== graph.entities.length ||
      links.size !== graph.relationships.length
    )
      ctx.addIssue({ code: 'custom', message: 'Duplicate IDs in extraction' })
    for (const edge of graph.relationships)
      if (!nodes.has(edge.from) || !nodes.has(edge.to))
        ctx.addIssue({
          code: 'custom',
          message: `Missing endpoint for ${edge.id}`,
        })
  })
export const comparisonSchema = z.object({ changes: z.array(change) })
const revision = z.object({
  extraction,
  projection: z.object({ title: z.string(), id }),
  provenance: z
    .object({
      revision: z.object({ commit: z.string().optional() }).optional(),
    })
    .optional(),
})
const documentSchema = z.object({
  before: revision,
  after: revision,
  comparison: comparisonSchema,
})
export type Change = z.infer<typeof change>
export type Mark = Change['status']
type Review = { change?: Mark; was?: Record<string, unknown> }
export type Entity = z.infer<typeof entity> & Review
export type Relationship = z.infer<typeof edge> & Review
export type Item = Entity | Relationship
export type Graph = {
  schema: z.infer<typeof extraction>['schema']
  entities: Entity[]
  relationships: Relationship[]
}
