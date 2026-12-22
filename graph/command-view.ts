import type { Command, Occurrence } from './commands.ts'
import type { Item, Relationship } from '../review/comparison.ts'

export function commandView(
  page: Command,
  commands: Command[],
  open: (index: number) => void,
  selectable: boolean,
) {
  const view = make('section', '', 'cli')
  const args = page.entries
    .filter((x) => x.role === 'positional')
    .sort((a, b) => ('order' in a ? a.order : 0) - ('order' in b ? b.order : 0))
  const children = page.entries.filter((x) => x.role === 'subcommand')
  const options = page.entries.filter((x) => x.role === 'option')
  const synopsis = [page.owner.label]
  for (const entry of args)
    if (entry.role === 'positional')
      synopsis.push(
        entry.occurrence.kind === 'required'
          ? entry.target.label
          : `[${entry.target.label}]`,
      )
  if (children.length) synopsis.push('<command>')
  if (options.length) synopsis.push('[options]')
  const usage = make('div', '', 'usage')
  usage.append(make('code', synopsis.join(' ')))
  bind(usage, page.owner, selectable)
  view.append(usage)
  if (page.description) view.append(make('p', page.description))
  function group(heading: string, rows: Command['entries']) {
    if (!rows.length) return
    view.append(make('h2', heading))
    for (const entry of rows) {
      const row = make('div', '', 'cli-row')
      row.append(make('code', entry.target.label), make('span', entry.type))
      bind(row, entry.target, selectable, entry.edge)
      if (entry.role === 'subcommand') {
        const target = entry.command.target
        const jump = make('button', 'Open →')
        jump.setAttribute('aria-label', `Open ${target.label}`)
        bind(jump, entry.command.edge, true)
        jump.onclick = (e) => {
          e.stopPropagation()
          open(commands.findIndex((c) => c.owner.id === target.id))
        }
        jump.onkeydown = (e) => e.stopPropagation()
        row.append(jump)
      } else {
        const rule = qualifier(entry.occurrence)
        if (rule) row.append(make('span', rule, 'qualifier'))
      }
      view.append(row)
    }
  }
  group('Commands', children)
  group('Arguments', args)
  group('Options', options)
  return view
}
function qualifier(rule: Occurrence) {
  switch (rule.kind) {
    case 'flag':
      return ''
    case 'default':
      return `default: ${rule.value || '""'}`
    case 'unless':
      return `required unless ${rule.option}`
    default:
      return rule.kind
  }
}
function bind(
  el: HTMLElement,
  item: Item,
  enabled: boolean,
  edge?: Relationship,
) {
  el.dataset.entityId = item.id
  if (edge) el.dataset.edgeId = edge.id
  el.tabIndex = enabled ? 0 : -1
  el.setAttribute('role', enabled ? 'button' : 'group')
  const change = item.change ?? edge?.change
  if (change) {
    el.dataset.change = change
    el.append(make('small', change))
  }
}
function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = '',
  cls = '',
) {
  const el = document.createElement(tag)
  el.textContent = text
  el.className = cls
  return el
}
