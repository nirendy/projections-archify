import { z } from 'zod'
import type { Change, Mark, Graph } from '../review/comparison.ts'

export function sequence(input: unknown, title = 'Message sequence') {
  return diagram(timeline(input), title)
}
export function compare(
  {
    before,
    after,
    comparison,
  }: {
    before: { extraction: Graph }
    after: { extraction: Graph }
    comparison: { changes: Change[] }
  },
  title = 'Message sequence',
) {
  const base = timeline(before.extraction),
    head = timeline(after.extraction)
  const merged = {
    entities: merge(base.entities, head.entities),
    relationships: merge(base.relationships, head.relationships),
  }
  const changes = diagram(merged, title)
  const rows = comparison.changes.map((change) =>
    markChange(base, head, changes, change),
  )
  if (rows.length) changes.meta.viewBox[1] += 60
  return {
    before: diagram(base, title),
    changes,
    after: diagram(head, title),
    rows,
  }
}
const order = z.number().int()
const participant = z.object({
  id: z.string(),
  label: z.string(),
  data: z.looseObject({
    order,
    type: z.string().optional(),
    sublabel: z.string().optional(),
  }),
})
const message = z.object({
  id: z.string(),
  from: z.string(),
  to: z.string(),
  data: z.looseObject({
    order,
    label: z.string(),
    phase: z.string().optional(),
    variant: z.string().optional(),
  }),
})
const timelineSchema = z.object({
  entities: z.array(participant),
  relationships: z.array(message),
})
type Timeline = z.infer<typeof timelineSchema>
type Event = Timeline['entities'][number] | Timeline['relationships'][number]
function timeline(input: unknown) {
  const graph = timelineSchema.parse(input)
  for (const rows of [graph.entities, graph.relationships]) {
    rows.sort((a, b) => a.data.order - b.data.order)
    if (rows.some((x, i) => x.data.order === rows[i - 1]?.data.order))
      throw Error('Duplicate sequence order')
  }
  return graph
}
function merge<T extends Event>(before: T[], after: T[]) {
  const survivors = new Set(after.map((x) => x.id))
  const removed = new Map<string | undefined, T[]>()
  let anchor: string | undefined
  for (const row of [...before].reverse()) {
    if (survivors.has(row.id)) {
      anchor = row.id
      continue
    }
    const group = removed.get(anchor) ?? []
    group.push(row)
    removed.set(anchor, group)
  }
  const preceding = (id?: string) => removed.get(id)?.reverse() ?? []
  return [
    ...after.flatMap((row) => [...preceding(row.id), row]),
    ...preceding(),
  ]
}
function describe(item: Event) {
  return 'from' in item
    ? `${item.from} → ${item.to}: ${item.data.label}`
    : [item.label, item.data.sublabel].filter(Boolean).join(' · ')
}
function markChange(
  base: Timeline,
  head: Timeline,
  changes: ReturnType<typeof diagram>,
  change: Change,
) {
  const { collection, status } = change
  const old = base[collection].find((x) => x.id === change.before[0])
  const next = head[collection].find((x) => x.id === change.after[0])
  const item = next ?? old
  if (!item || (old && next && old.id !== next.id))
    throw Error('Expected stable sequence identifiers')
  const id = item.id
  const mark = (
    collection === 'entities' ? changes.participants : changes.messages
  ).find((x) => x.id === id)
  if (!mark) throw Error(`Unknown sequence entry ${id}`)
  mark.change = status
  let text = describe(item)
  if (old && next) {
    if (describe(old) !== describe(next))
      text = `${describe(old)} → ${describe(next)}`
    else {
      const keys = new Set([
        ...Object.keys(old.data),
        ...Object.keys(next.data),
      ])
      const fields = [...keys].filter(
        (k) => JSON.stringify(old.data[k]) !== JSON.stringify(next.data[k]),
      )
      if (fields.length)
        text += ` · ${fields.map((k) => `${k}: ${old.data[k] ?? '—'} → ${next.data[k] ?? '—'}`).join(', ')}`
    }
    if (
      'from' in old &&
      'from' in next &&
      old.from === next.from &&
      old.to === next.to &&
      old.data.label !== next.data.label
    ) {
      const label = `${old.data.label} → ${next.data.label}`
      text = `${old.from} → ${next.to}: ${label}`
      const column = (key: string) =>
        changes.participants.findIndex((p) => p.id === key)
      if (
        label.length * 8 + 64 <
        Math.abs(column(next.to) - column(next.from)) * 160
      )
        mark.label = label
    }
  }
  return { id, status, text }
}
function diagram(graph: Timeline, title: string) {
  const participants: {
    id: string
    label: string
    type: string
    sublabel: string
    change?: Mark
  }[] = graph.entities.map(({ id, label, data }) => ({
    id,
    label,
    type: data.type ?? 'backend',
    sublabel: data.sublabel ?? '',
  }))
  const segments: { from: number; to: number; label: string }[] = [],
    messages: {
      id: string
      from: string
      to: string
      y: number
      label: string
      variant: string
      change?: Mark
    }[] = []
  let y = 150
  for (const { id, from, to, data } of graph.relationships) {
    const phase = data.phase ?? 'Flow'
    if (segments.at(-1)?.label !== phase) {
      y += 36
      segments.push({ from: y - 14, to: y + 14, label: phase })
    }
    messages.push({
      id,
      from,
      to,
      y,
      label: data.label,
      variant: data.variant ?? 'default',
    })
    segments[segments.length - 1].to = y + 14
    y += 32
  }
  const activations = participants.slice(1).flatMap(({ id, type }) => {
    const events = messages.filter((m) => m.from === id || m.to === id)
    return events.length
      ? [
          {
            participant: id,
            type,
            from: events[0].y - 6,
            to: events[events.length - 1].y + 6,
          },
        ]
      : []
  })

  return {
    schema_version: 1,
    diagram_type: 'sequence',
    meta: {
      title,
      output: 'sequence.html',
      viewBox: [Math.max(1080, participants.length * 180), y + 94],
      column_fit: 'spread',
      animation: 'trace',
      quality_profile: 'showcase',
    },
    participants,
    segments,
    messages,
    activations,
    cards: [],
  }
}
