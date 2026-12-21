// Projections sorts items by ID; a sequence needs explicit causal order.
function ordered(items) {
  const seen = new Set()
  for (const { id, data } of items) {
    if (!Number.isInteger(data?.order) || seen.has(data.order))
      throw Error(`Missing or duplicate order: ${id}`)
    seen.add(data.order)
  }
  return [...items].sort((a, b) => a.data.order - b.data.order)
}
export function sequence(graph, title = 'Message sequence') {
  const participants = ordered(graph.entities).map(({ id, label, data }) => ({
    id,
    label,
    type: data.type ?? 'backend',
    sublabel: data.sublabel ?? '',
  }))
  const segments = [],
    messages = []
  let y = 150
  for (const { id, from, to, data } of ordered(graph.relationships)) {
    const phase = data.phase ?? 'Flow'
    if (segments.at(-1)?.label !== phase) {
      y += 36
      segments.push({ from: y - 14, label: phase })
    }
    messages.push({
      id,
      from,
      to,
      y,
      label: data.label,
      variant: data.variant ?? 'default',
    })
    segments.at(-1).to = y + 14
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
            to: events.at(-1).y + 6,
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
