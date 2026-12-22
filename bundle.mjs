// Compile just Archify's SVG path. File I/O, CLI repair probes and brand downloads
// aren't allowed inside a Projections frame; don't emulate Node there.
import { build } from 'esbuild'
import { readFileSync as read } from 'node:fs'
const root = '.cache/archify/archify'
const locales = JSON.stringify({
  catalogs: [{ locale: 'en', file: 'en.json' }],
})
for (const [name, entry] of Object.entries({
  sequence: `${root}/renderers/sequence/render-sequence.mjs`,
  graphs: 'graphs.entry.mjs',
}))
  await build({
    entryPoints: [entry],
    bundle: true,
    format: 'esm',
    outfile: `.cache/${name}.js`,
    define: { 'process.env': '{}', SharedArrayBuffer: 'ArrayBuffer' },
    plugins: [
      {
        name: 'archify-svg',
        setup(b) {
          b.onResolve(
            {
              filter:
                /^(node:)|\/(cli|check-render-output|reference-repair|path-semantics|generated-brand-marks)\.mjs$/,
            },
            (args) => ({ path: args.path + '.cjs', namespace: 'server' }),
          )
          b.onLoad({ filter: /.*/, namespace: 'server' }, () => ({
            contents: `module.exports = { BRAND_MARKS: [],referenceProbe:()=>undefined,referenceSceneSize:()=>Infinity,parentCandidates:()=>()=>[], AsyncLocalStorage:class {getStore(){return this.value} run(value,fn){const prev=this.value;this.value=value;try{return fn()}finally{this.value=prev}}} }`,
          }))
          b.onLoad({ filter: /i18n\.mjs$/ }, ({ path }) => ({
            contents: read(path, 'utf8')
              .replace(/const LOCALES_DIR = .*;/, '')
              .replace(
                /function readLocaleData[\s\S]*?\n}/,
                `function readLocaleData(file){return file==='manifest.json'?${locales}:${read(root + '/locales/en.json')}}`,
              ),
          }))
          b.onLoad({ filter: /render-(sequence|tree)\.mjs$/ }, ({ path }) => ({
            contents: read(path, 'utf8').split(
              'export async function renderFile',
            )[0],
          }))
        },
      },
    ],
  })
// Keep the pinned template's actual theme, Latin font and SVG classes, not its page chrome.
const template = read(root + '/assets/template.html', 'utf8')
function section(start, end) {
  const i = template.indexOf(start),
    j = template.indexOf(end, i + start.length)
  if (i < 0 || j < 0) throw Error(`Upstream stylesheet changed near ${start}`)
  return template.slice(i, j)
}
const css = [
  section('/* latin */', '}').concat('}'),
  section('    :root,', '/* ==='),
  section('    svg {', '    .diagram-container'),
  section('    .c-lane ', '}') + '}',
  section('    .c-grid ', '    /* Arrows */'),
  section('    .c-change-swatch-added', '    /* Stable semantic exploration'),
  section('    /* Arrows */', '    /* Connector edge-label'),
].join('\n')
const { writeFileSync } = await import('node:fs')
writeFileSync('.cache/archify.css', css)
// Tree styling is generated from a trusted empty template, never from user SVG.
const { compileTree } = await import('./.cache/graphs.js')
const tree = compileTree(
  { meta: { title: 'Tree' }, nodes: [{ id: 'root', label: 'Tree' }] },
  { discoverFixes: false },
).renderSvg()
writeFileSync(
  '.cache/archify.css',
  css + '\n' + tree.match(/<style>([\s\S]*?)<\/style>/)[1],
)
