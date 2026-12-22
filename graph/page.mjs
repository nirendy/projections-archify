import { existsSync, readFileSync } from 'node:fs'
export function graphPage(document) {
  const json = JSON.stringify(document).replaceAll('<', '\\u003c')
  const entry = new URL('../dist/graph/index.html', import.meta.url)
  if (!existsSync(entry))
    throw Error(
      'Graph renderer is not built. Run npm run setup and npm run build first.',
    )
  const template = readFileSync(entry, 'utf8')
  // Preserve JS regex ranges when GitHub transports Unicode null escapes.
  const page = template.replaceAll('\\u0000', '\\x00')
  if (!template.includes('<body>')) throw Error('Renderer entry changed')
  return page.replace(
    '<body>',
    () =>
      `<body><script type="application/json" id="comparison">${json}</script>`,
  )
}
