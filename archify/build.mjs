import ts from 'typescript'
import { fileURLToPath } from 'node:url'
// Compile just Archify's SVG path. File I/O, CLI repair probes and brand downloads
// aren't allowed inside a Projections frame; don't emulate Node there.
import { build } from 'esbuild'
import { readFileSync as read } from 'node:fs'
const root = '.cache/archify/archify'
for (const [name, entry] of Object.entries({
  sequence: `${root}/renderers/sequence/render-sequence.mjs`,
  graphs: 'archify/graphs.entry.mjs',
}))
  await build({
    entryPoints: [entry],
    bundle: true,
    format: 'esm',
    outfile: `.cache/${name}.js`,
    define: {
      'process.env': '{}',
      'process.argv': '[]',
      'import.meta.url': JSON.stringify('file:///renderers/shared/module.mjs'),
      SharedArrayBuffer: 'ArrayBuffer',
    },
    plugins: [
      {
        name: 'archify-svg',
        setup(b) {
          b.onLoad(
            { filter: /render-(tree|sequence|class)\.mjs$/ },
            ({ path }) => {
              const code = read(path, 'utf8')
              const source = ts.createSourceFile(
                path,
                code,
                ts.ScriptTarget.Latest,
              )
              const entry = source.statements.at(-1)
              if (
                !entry ||
                !ts.isIfStatement(entry) ||
                !entry.expression.getText(source).startsWith('sameEntry(') ||
                entry.thenStatement.getText(source).replaceAll(/\s/g, '') !==
                  '{awaitrenderFile();}' ||
                entry.elseStatement
              )
                throw Error(`Unexpected Archify CLI entry in ${path}`)
              const internal = path.endsWith('render-class.mjs')
                ? '\nexport { compileClass }'
                : ''
              return {
                contents: code.slice(0, entry.getFullStart()) + internal,
              }
            },
          )
          b.onResolve(
            {
              filter:
                /^(node:(fs|path|url|net|async_hooks|crypto|dns\/promises|http|https))$|\/(validator|visual-check-browser|cli|check-render-output|path-semantics|generated-brand-marks)\.mjs$/,
            },
            () => ({
              path: fileURLToPath(
                new URL('./browser-platform.mjs', import.meta.url),
              ),
            }),
          )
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
  section('    /* Dashed boundary variants */', '    /* Live plays'),
].join('\n')
const { writeFileSync } = await import('node:fs')
// Tree and class styling is generated from trusted templates, never from user SVG.
const { compileTree, compileClass } = await import('../.cache/graphs.js')
const tree = compileTree(
  { meta: { title: 'Tree' }, nodes: [{ id: 'root', label: 'Tree' }] },
  { discoverFixes: false },
).renderSvg()
const type = (id, change) => ({
  id,
  label: id,
  kind: 'record',
  change,
  attributes: [{ name: 'field', type: 'B', previousType: 'A', change }],
})
const classes = compileClass(
  {
    schema_version: 1,
    diagram_type: 'class',
    meta: { title: 'Class' },
    types: [type('a', 'added'), type('b', 'modified'), type('c', 'removed')],
    relationships: [
      { from: 'a', to: 'b', kind: 'association', change: 'added' },
      { from: 'b', to: 'c', kind: 'association', change: 'removed' },
    ],
  },
  { discoverFixes: false },
).renderSvg()
writeFileSync(
  '.cache/archify.css',
  [css, tree, classes]
    .map((x) => x.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? x)
    .join('\n'),
)
