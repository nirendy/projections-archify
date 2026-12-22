import { z } from 'zod'
import type { Group, Link, Section } from './sections.ts'

export function commands(sections: Section[]): Command[] | null {
  if (
    !sections.some(
      (s) => s.kind === 'group' && s.owner.data?.role === 'command',
    )
  )
    return null
  const children = new Set<string>()
  const descriptions = new Map<string, string>()
  const result = sections.map((section) => {
    if (section.kind !== 'group' || section.owner.data?.role !== 'command')
      throw Error('Expected command groups')
    const entries = members(section)
    for (const entry of entries)
      if (entry.role === 'subcommand') {
        children.add(entry.command.edge.to)
        descriptions.set(entry.command.edge.to, entry.type)
      }
    return { ...section, entries }
  })
  return result
    .map((group) => ({
      ...group,
      description: descriptions.get(group.owner.id),
    }))
    .sort(
      (a, b) =>
        Number(children.has(a.owner.id)) - Number(children.has(b.owner.id)),
    )
}

const occurrence = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('default'), value: z.string() }),
  z.object({ kind: z.literal('unless'), option: z.string() }),
  z.object({ kind: z.enum(['required', 'optional', 'repeatable', 'flag']) }),
])
const member = z.discriminatedUnion('role', [
  z.object({ role: z.literal('subcommand'), type: z.string() }),
  z.object({
    role: z.enum(['option', 'positional']),
    type: z.string(),
    occurrence,
  }),
])
const location = z
  .array(z.object({ location: z.object({ line: z.number() }) }))
  .min(1)
export type Occurrence = z.infer<typeof occurrence>
type Entry = Link &
  (
    | { role: 'subcommand'; type: string; command: Link }
    | {
        role: 'option' | 'positional'
        type: string
        occurrence: Occurrence
        order: number
      }
  )
export type Command = Group & {
  entries: Entry[]
  description: string | undefined
}
function members(group: Group): Entry[] {
  const destinations = new Map<string, Link>()
  for (const link of group.links)
    if (link.edge.kind === 'relation') {
      const [column] = z.tuple([z.string()]).parse(link.edge.data?.columns)
      destinations.set(column, link)
    }
  return group.links
    .filter((link) => link.edge.kind === 'contains')
    .map((link) => {
      const field = member.parse(link.target.data)
      if (field.role === 'subcommand') {
        const command = destinations.get(link.target.label)
        if (!command) throw Error(`Missing command: ${link.target.label}`)
        return { ...link, ...field, command }
      }
      const order =
        field.role === 'positional'
          ? location.parse(link.target.evidence)[0].location.line
          : 0
      return { ...link, ...field, order }
    })
}
