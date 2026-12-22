import { execFileSync } from 'node:child_process'

const tracked = execFileSync(
  'git',
  ['ls-files', '-z', '--', 'dist/', 'graph-dist/', '.cache/', 'node_modules/'],
  { encoding: 'utf8' },
)
if (tracked) {
  throw Error(
    `Generated files belong in CI artifacts, not Git. Unstage ${tracked.split('\0')[0]}`,
  )
}
