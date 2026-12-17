import { readFileSync } from 'node:fs'
import { replayWave } from '../src/wave-trace.ts'

const files = process.argv.slice(2)
const count = files[0] === '--count' ? Number(files.splice(0, 2)[1]) : undefined
if (count !== undefined && (!Number.isInteger(count) || count < 0)) throw Error('Expected a nonnegative pass count')
for (const file of files) {
  const {version, expected, frames} = JSON.parse(readFileSync(file, 'utf8'))
  if (version !== 1 || typeof expected !== 'boolean' || !frames?.length) throw Error('Invalid wave trace: ' + file)
  const hits = replayWave(frames).flatMap((direction, i) => direction ? [{ms: Math.round(frames[i].time), direction}] : [])
  const target = count ?? Number(expected)
  console.log(file, {expected: target, recorded: frames.filter(f => f.detected).length, hits})
  if (hits.length !== target) process.exitCode = 1
}
