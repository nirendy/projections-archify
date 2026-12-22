import { readFileSync, writeFileSync } from 'node:fs'
import { sequence } from './sequence/timeline.ts'
const [source, target, title] = process.argv.slice(2)
const { extraction } = JSON.parse(readFileSync(source))
writeFileSync(target, JSON.stringify(sequence(extraction, title), null, 2))
