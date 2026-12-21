// Build a single offline PR page. Archify owns the interactive Changes view;
// the two snapshots have their own SVG ids so markers never cross revisions.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compare } from './compare.mjs'
import { renderSequence } from './.cache/archify/archify/renderers/sequence/render-sequence.mjs'
const [input, output, title] = process.argv.slice(2)
const doc = JSON.parse(readFileSync(input))
const views = compare(doc, title)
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
          new URL('./.cache/archify/archify/bin/archify.mjs', import.meta.url),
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
const panel = `<style>
#revision-bar{margin:0 0 16px;font:14px/1.6 system-ui;color:var(--text-muted)}
#revision-bar button{font:inherit;color:var(--text);background:var(--panel);border:1px solid var(--panel-border);border-radius:8px;padding:6px 12px;margin:3px;cursor:pointer}
#revision-bar button:is([aria-pressed=true],:hover){border-color:var(--frontend-stroke);color:var(--frontend-stroke)}
#revision-summary{margin-top:8px}#revision-summary b{text-transform:capitalize}
#revision-summary .added{color:var(--backend-stroke)}#revision-summary .modified{color:var(--cloud-stroke)}#revision-summary .removed{color:var(--security-stroke)}
#revision-snapshot{overflow:auto;background:var(--panel);border-radius:16px}#revision-snapshot svg{min-width:780px}
body[data-snapshot] .diagram-container,body[data-snapshot] .toolbar,body[data-snapshot] #revision-summary{display:none!important}
[data-review-focus]{outline:2px solid var(--frontend-stroke);outline-offset:5px}
</style><section id="revision-bar"><nav aria-label="Sequence revision">${buttons}</nav><div id="revision-summary">${summary}</div></section>
<div id="revision-snapshot" hidden></div>
<template id="revision-before">${snapshot('before')}</template><template id="revision-after">${snapshot('after')}</template>`
const events = `<script>
(()=>{
 const bar=document.getElementById('revision-bar'),panel=document.getElementById('revision-snapshot');
 bar.addEventListener('click',event=>{
  const button=event.target.closest('button');if(!button)return;
  const {view,targetId}=button.dataset;
  document.querySelector('[data-review-focus]')?.removeAttribute('data-review-focus');
  if(view){
   for(const other of bar.querySelectorAll('[data-view]'))other.setAttribute('aria-pressed',String(button===other));
   panel.hidden=view==='changes';document.body.toggleAttribute('data-snapshot',!panel.hidden);
   panel.replaceChildren();if(!panel.hidden)panel.append(document.getElementById('revision-'+view).content.cloneNode(true));
  }else{
   const mark=Array.from(document.querySelectorAll('.diagram-container [data-change]')).find(el=>el.dataset.edgeId===targetId||el.dataset.nodeId===targetId);
   mark?.setAttribute('data-review-focus','');mark?.scrollIntoView({block:'center',inline:'center'});
  }
 });
})();</script>`
const html = render()
if (!html.includes('<!-- Main Diagram -->') || !html.includes('</body>'))
  throw Error('Archify page template changed')
writeFileSync(
  output,
  html
    .replace('<!-- Main Diagram -->', () => panel)
    .replace('</body>', () => events + '</body>'),
)
