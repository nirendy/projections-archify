// The CLI extractor uses database/v0 as a transport, not as a domain model.
export function commandPages(graph, pages) {
  if (
    graph.schema !== 'database/v0' ||
    !graph.entities.some(
      (x) => x.kind === 'column' && x.label?.startsWith('--'),
    )
  )
    return null
  const commands = pages.filter((p) => p.owner?.kind === 'table')
  const targets = new Set(
    graph.relationships.filter((e) => e.kind === 'relation').map((e) => e.to),
  )
  return commands.sort(
    (a, b) => Number(targets.has(a.owner.id)) - Number(targets.has(b.owner.id)),
  )
}
export function parts(type = '') {
  const suffix = type.match(
    / \((required(?: unless .+)?|optional|repeatable)\)$/,
  )
  const split = type.indexOf(' = ')
  if (split >= 0)
    return [type.slice(0, split), `default: ${type.slice(split + 3)}`]
  return suffix ? [type.slice(0, -suffix[0].length), suffix[1]] : [type, '']
}
export function commandView(page, commands, open, selectable) {
  const make = (tag, text, cls) => {
    const e = document.createElement(tag)
    if (text) e.textContent = text
    if (cls) e.className = cls
    return e
  }
  const view = make('section', null, 'cli')
  const { owner, edges, items } = page
  const args = items.filter((x) => x.kind === 'column')
  const positionals = args
    .filter((x) => x.label.startsWith('<'))
    .sort(
      (a, b) =>
        (a.evidence?.[0]?.location?.line ?? 0) -
        (b.evidence?.[0]?.location?.line ?? 0),
    )
  const options = args.filter((x) => x.label.startsWith('-'))
  const children = args.filter(
    (x) => !positionals.includes(x) && !options.includes(x),
  )
  const synopsis = [
    owner.label,
    ...positionals.map((x) =>
      parts(x.data.type)[1] === 'required' ? x.label : `[${x.label}]`,
    ),
  ]
  if (children.length) synopsis.push('<command>')
  if (options.length) synopsis.push('[options]')
  const usage = make('div', null, 'usage')
  usage.append(make('code', synopsis.join(' ')))
  function bind(el, item, edge) {
    el.dataset.entityId = item.id
    if (edge) el.dataset.edgeId = edge.id
    el.tabIndex = selectable ? 0 : -1
    el.setAttribute('role', 'button')
    const change = item.change ?? edge?.change
    if (change) {
      el.dataset.change = change
      el.append(make('small', change))
    }
  }
  bind(usage, owner)
  view.append(usage)
  const parent = commands.find((p) =>
    p.edges.some((x) => x.kind === 'relation' && x.to === owner.id),
  )
  const about = parent?.items.find(
    (x) => x.kind === 'column' && parent.label + ' ' + x.label === owner.label,
  )?.data.type
  if (about) view.append(make('p', about))
  for (const [heading, rows] of [
    ['Commands', children],
    ['Arguments', positionals],
    ['Options', options],
  ]) {
    if (!rows.length) continue
    view.append(make('h2', heading))
    for (const item of rows) {
      const row = make('div', null, 'cli-row')
      const [type, note] = parts(item.data.type)
      row.append(make('code', item.label), make('span', type))
      if (note) row.append(make('span', note, 'qualifier'))
      bind(
        row,
        item,
        edges.find((x) => x.kind === 'contains' && x.to === item.id),
      )
      const relation = edges.find(
        (x) => x.kind === 'relation' && x.data?.columns?.includes(item.label),
      )
      if (relation) {
        const dest = commands.findIndex((p) => p.owner.id === relation.to)
        if (dest >= 0) {
          const jump = make('button', 'Open →')
          jump.setAttribute('aria-label', `Open ${commands[dest].label}`)
          jump.dataset.edgeId = relation.id
          jump.dataset.entityId = relation.id
          jump.onclick = (e) => {
            e.stopPropagation()
            open(dest)
          }
          jump.onkeydown = (e) => e.stopPropagation()
          if (relation.change) jump.dataset.change = relation.change
          row.append(jump)
        }
      }
      view.append(row)
    }
  }
  return view
}
