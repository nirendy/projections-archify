import { readFileSync, writeFileSync } from 'node:fs'
const [input, output] = process.argv.slice(2)
const document = JSON.parse(readFileSync(input))
const json = JSON.stringify(document).replaceAll('<', '\\u003c')
const template = readFileSync(
  new URL('./graph-dist/index.html', import.meta.url),
  'utf8',
)
// Preserve JS regex ranges when GitHub transports Unicode null escapes.
const page = template.replaceAll('\\u0000', '\\x00')
if (!template.includes('<body>')) throw Error('Renderer entry changed')
writeFileSync(
  output,
  page.replace(
    '<body>',
    () =>
      `<body><script type="application/json" id="comparison">${json}</script>`,
  ),
)
