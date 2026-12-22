import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compare } from './timeline.ts'
import { renderSequence } from '../.cache/archify/archify/renderers/sequence/render-sequence.mjs'
export function sequencePage(doc, title) {
  const views = compare(doc, title)
  const css = readFileSync(new URL('./revisions.css', import.meta.url), 'utf8')
  const script = readFileSync(
    new URL('./revisions.js', import.meta.url),
    'utf8',
  )
  const escape = (value) =>
    String(value)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
  function snapshot(key) {
    const data = views[key]
    if (!data.messages.length) return '<p>No messages in this revision.</p>'
    return renderSequence(data, { discoverFixes: false })
      .replace(/(\sid="|url\(#|href="#|aria-labelledby=")/g, `$1${key}-`)
      .replaceAll(
        ' archify-diagram-description',
        ' ' + key + '-archify-diagram-description',
      )
      .replace('data-animation="trace"', '')
  }
  function render() {
    const dir = mkdtempSync(join(tmpdir(), 'archify-'))
    try {
      writeFileSync(join(dir, 'changes.json'), JSON.stringify(views.changes))
      execFileSync(
        process.execPath,
        [
          fileURLToPath(
            new URL(
              '../.cache/archify/archify/bin/archify.mjs',
              import.meta.url,
            ),
          ),
          'render',
          'sequence',
          'changes.json',
          'review.html',
          '--quality',
          'showcase',
        ],
        { cwd: dir },
      )
      return readFileSync(join(dir, 'review.html'), 'utf8')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  const summary =
    views.rows
      .map(
        ({ id, status, text }) =>
          `<button type="button" data-target-id="${escape(id)}"><b class="${status}">${status}</b> ${escape(text)}</button>`,
      )
      .join('') || 'No sequence changes detected.'
  const buttons = ['before', 'changes', 'after']
    .map((key) => {
      const detail =
        key === 'changes'
          ? views.rows.length
          : doc[key].provenance?.revision?.commit?.slice(0, 7)
      return `<button type="button" data-view="${key}" aria-pressed="${key === 'changes'}">${key[0].toUpperCase() + key.slice(1)}${detail != null ? ' · ' + escape(detail) : ''}</button>`
    })
    .join('')
  const panel = `<style>${css}</style><section id="revision-bar"><nav aria-label="Sequence revision">${buttons}</nav><div id="revision-summary">${summary}</div></section>
<div id="revision-snapshot" hidden></div>
<template id="revision-before">${snapshot('before')}</template><template id="revision-after">${snapshot('after')}</template>`
  const events = `<script>${script}</script>`
  const html = render()
  if (
    !html.includes('<div class="diagram-container"') ||
    !html.includes('</body>')
  )
    throw Error('Archify page template changed')
  return html
    .replace('<div class="diagram-container"', (match) => panel + match)
    .replace('</body>', () => events + '</body>')
}
