import { readFileSync, writeFileSync } from 'node:fs'
const source = '.cache/archify/archify/'
export function includeNotices(directory) {
  const target = `${directory}/THIRD_PARTY_NOTICES.txt`
  const notes = [
    readFileSync(target, 'utf8'),
    'Archify: adapted SVG renderer and template styles for the browser. CLI tools omitted.',
    ...[
      'NOTICE',
      'LICENSE',
      'LICENSE-MIT',
      'assets/JetBrainsMono-OFL.txt',
      'THIRD_PARTY_NOTICES.md',
    ].map((file) => readFileSync(source + file, 'utf8')),
    readFileSync('node_modules/dompurify/LICENSE', 'utf8'),
  ]
  writeFileSync(
    target,
    notes
      .join('\n\n')
      .replace(/[ \t]+$/gm, '')
      .trim() + '\n',
  )
}
