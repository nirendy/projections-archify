import { readFileSync, writeFileSync } from 'node:fs'
import { readComparison } from './review/comparison.ts'
import { graphPage } from './graph/page.mjs'
const [input, output, title] = process.argv.slice(2)
if (!input || !output)
  throw Error('Usage: node review.mjs comparison.json review.html [title]')
const doc = readComparison(JSON.parse(readFileSync(input, 'utf8')))
const page =
  doc.after.extraction.schema === 'graph/v0'
    ? (await import('./sequence/page.mjs')).sequencePage(
        doc,
        title ?? doc.after.projection.title,
      )
    : graphPage(doc)
writeFileSync(output, page)
