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
