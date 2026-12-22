import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const dir = mkdtempSync(join(tmpdir(), 'review-'))
try {
  const files = ['heft-cli', 'heft-protocol'].map((id) => {
    const extraction = JSON.parse(
      readFileSync(`checks/fixtures/${id}.json`, 'utf8'),
    )
    const snapshot = { projection: { id, title: id }, extraction }
    const source = join(dir, id + '.json'),
      output = join(dir, id + '.html')
    writeFileSync(
      source,
      JSON.stringify({
        before: snapshot,
        after: snapshot,
        comparison: { changes: [] },
      }),
    )
    execFileSync(process.execPath, ['review.mjs', source, output])
    return output
  })
  execFileSync(process.execPath, ['checks/embedded.mjs', ...files], {
    stdio: 'inherit',
  })
} finally {
  rmSync(dir, { recursive: true, force: true })
}
