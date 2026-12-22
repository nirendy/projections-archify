import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sequence } from './adapter.mjs'
import { renderSequence } from './.cache/sequence.js'
import { renderSequence as upstream } from './.cache/archify/archify/renderers/sequence/render-sequence.mjs'
import fixture from './examples/heft.json' with { type: 'json' }
const graph = fixture.extraction
test('browser build matches upstream Archify on a source-backed scan', () => {
  const diagram = sequence(graph)
  assert.equal(diagram.messages.length, 11)
  assert.equal(diagram.messages[0].id, 'start')
  assert.equal(diagram.messages.at(-1).id, 'return')
  assert.deepEqual(
    diagram.segments.map((s) => s.label),
    ['Request', 'Walk', 'Result'],
  )
  assert.equal(
    renderSequence(diagram, { discoverFixes: false }),
    upstream(sequence(graph), { discoverFixes: false }),
  )
})
test('reject ambiguous message order instead of inferring it from IDs', () => {
  assert.throws(
    () =>
      sequence({
        ...graph,
        relationships: [...graph.relationships, graph.relationships[0]],
      }),
    /order/,
  )
})

import { compare } from './compare.mjs'
const revision = (extraction) => ({ extraction })
function comparison(head, changes) {
  return compare({
    before: revision(graph),
    after: revision(head),
    comparison: { changes },
  })
}
test('an unchanged sequence has no synthetic changes', () => {
  const result = comparison(graph, [])
  assert.deepEqual(result.changes, result.after)
  assert.deepEqual(result.rows, [])
})
test('the union keeps removed arrows even when a new arrow reuses their position', () => {
  const head = structuredClone(graph)
  head.relationships.find((item) => item.id === 'poll').data.label =
    'poll · 500 ms'
  head.relationships.find((item) => item.id === 'notify').id = 'replacement'
  head.entities.find((item) => item.id === 'agent').label = 'Remote agent'
  const views = comparison(head, [
    {
      collection: 'relationships',
      status: 'added',
      before: [],
      after: ['replacement'],
    },
    {
      collection: 'relationships',
      status: 'removed',
      before: ['notify'],
      after: [],
    },
    {
      collection: 'relationships',
      status: 'modified',
      before: ['poll'],
      after: ['poll'],
    },
    {
      collection: 'entities',
      status: 'modified',
      before: ['agent'],
      after: ['agent'],
    },
  ])
  const arrows = Object.fromEntries(
    views.changes.messages.map((m) => [m.id, m]),
  )
  assert.equal(arrows.notify.change, 'removed')
  assert.equal(arrows.replacement.change, 'added')
  assert.equal(arrows.poll.change, 'modified')
  assert.match(arrows.poll.label, /250 ms → .*500 ms/)
  assert.equal(
    views.changes.participants.find((p) => p.id === 'agent').change,
    'modified',
  )
  assert.equal(
    views.before.messages.find((m) => m.id === 'poll').label,
    'poll · 250 ms',
  )
  assert.equal(
    views.after.messages.find((m) => m.id === 'poll').label,
    'poll · 500 ms',
  )
  assert.equal(
    renderSequence(views.changes, { discoverFixes: false }),
    upstream(views.changes, { discoverFixes: false }),
  )
})
test('removed participants and their original messages remain visible in Changes', () => {
  const head = structuredClone(graph)
  head.entities = head.entities.filter((x) => x.id !== 'disk')
  head.relationships = head.relationships.filter((x) => x.id !== 'read')
  const { changes } = comparison(head, [
    { collection: 'entities', status: 'removed', before: ['disk'], after: [] },
    {
      collection: 'relationships',
      status: 'removed',
      before: ['read'],
      after: [],
    },
  ])
  assert.equal(
    changes.participants.find((p) => p.id === 'disk').change,
    'removed',
  )
  assert.match(
    upstream(changes, { discoverFixes: false }),
    /data-change="removed"/,
  )
})

import { pages, reviewGraph } from './graph.mjs'
for (const [schema, kind, other, link] of [
  ['dag/v0', 'trigger', 'job', 'triggers'],
  ['architecture/v0', 'request', 'event', 'emits'],
  ['database/v0', 'table', 'column', 'contains'],
  ['treemap/v0', 'folder', 'file', 'contains'],
]) {
  test(`${schema} draws both endpoints and preserves removed items`, () => {
    const a = { id: 'a', label: 'Source', kind, data: {} }
    const b = {
      id: 'b',
      label: 'Target',
      kind: other,
      data: { type: 'String', value: 35 },
    }
    const edge = { id: 'ab', from: 'a', to: 'b', kind: link, data: {} }
    const before = { entities: [a, b], relationships: [edge], schema }
    const after = { entities: [a], relationships: [], schema }
    const changes = [
      ['entities', 'b'],
      ['relationships', 'ab'],
    ].map(([collection, id]) => ({
      collection,
      id,
      status: 'removed',
      before: [id],
      after: [],
    }))
    const views = pages(reviewGraph(before, after, changes))
    assert.deepEqual(
      new Set(views.flatMap((v) => v.items.map((x) => x.id))),
      new Set(['a', 'b', 'ab']),
    )
    const svg = views.find((v) => v.items.some((x) => x.id === 'ab')).draw()
    assert.match(svg, /data-change="removed"/)
    assert.match(svg, /Target/)
    assert.equal(before.entities[1].change, undefined)
  })
}

import { parts } from './cli-view.mjs'
test('CLI values keep defaults and conditional requirements separate', () => {
  assert.deepEqual(parts('growth | shrink | all = growth'), [
    'growth | shrink | all',
    'default: growth',
  ])
  assert.deepEqual(parts('String (required unless --clear)'), [
    'String',
    'required unless --clear',
  ])
  assert.deepEqual(parts('flag'), ['flag', ''])
})
