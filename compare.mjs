import { sequence } from './adapter.mjs'

// Order survivors by the new revision. Insert each deleted item ahead of its
// next surviving neighbour, even if its old order is now occupied.
function union(before, after) {
  const ordered = (rows) =>
    [...rows].sort((a, b) => a.data.order - b.data.order)
  const items = ordered(after)
  const current = new Map(items.map((item) => [item.id, item]))
  let anchor = items.length
  for (const item of ordered(before).reverse()) {
    if (current.has(item.id)) anchor = items.indexOf(current.get(item.id))
    else items.splice(anchor, 0, item)
  }
  return items.map((item, order) => ({
    ...item,
    data: { ...item.data, order },
  }))
}
function describe(item) {
  if (!item) return ''
  return item.from
    ? `${item.from} → ${item.to}: ${item.data.label}`
    : [item.label, item.data.sublabel].filter(Boolean).join(' · ')
}
export function compare({ before, after, comparison }, title) {
  const base = before.extraction,
    head = after.extraction
  const changes = sequence(
    {
      entities: union(base.entities, head.entities),
      relationships: union(base.relationships, head.relationships),
    },
    title,
  )
  const rows = []
  for (const change of comparison.changes) {
    const { collection, status } = change
    if (
      !['entities', 'relationships'].includes(collection) ||
      change.before.length > 1 ||
      change.after.length > 1 ||
      !['added', 'removed', 'modified'].includes(status)
    )
      throw Error(`Unsupported correspondence: ${change.id}`)
    const old = base[collection].find((x) => x.id === change.before[0])
    const next = head[collection].find((x) => x.id === change.after[0])
    const id = (next ?? old).id
    const nodes =
      collection === 'entities' ? changes.participants : changes.messages
    const mark = nodes.find((x) => x.id === id)
    mark.change = status
    let text = describe(next ?? old)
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
        collection === 'relationships' &&
        old.from === next.from &&
        old.to === next.to &&
        old.data.label !== next.data.label
      ) {
        const label = `${old.data.label} → ${next.data.label}`
        text = `${old.from} → ${next.to}: ${label}`
        const column = (id) =>
          changes.participants.findIndex((p) => p.id === id)
        if (
          label.length * 8 + 64 <
          Math.abs(column(mark.to) - column(mark.from)) * 160
        )
          mark.label = label
      }
    }
    rows.push({ id, status, text })
  }
  if (rows.length) changes.meta.viewBox[1] += 60
  return {
    before: sequence(base, title),
    changes,
    after: sequence(head, title),
    rows,
  }
}
