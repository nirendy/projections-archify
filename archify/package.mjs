import { build } from 'vite'
import { rmSync } from 'node:fs'
import { includeNotices } from './notices.mjs'

rmSync('dist', { recursive: true, force: true })
for (const mode of ['sequence', 'graph']) {
  const outDir = `dist/${mode}`
  await build({ mode, build: { outDir } })
  includeNotices(outDir)
}
