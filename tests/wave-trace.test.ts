import { test } from 'node:test'
import assert from 'node:assert/strict'
import { replayGesture } from '../src/gesture-replay.ts'
import { frameMs } from '../src/gestures.ts'
import { replayWave } from '../src/wave-trace.ts'

test('wave replay preserves live detections across JSON and tracker resets', () => {
  const frames = [false, true].flatMap((mirror, run) =>
    replayGesture('arm-wave', 1, mirror, { shoulderSteps: false }).map(({ pose, motion }, i) => ({
      time: run * 5000 + i * frameMs, points: pose, reset: i === 0, aspect: 4/3,
      sensitivity: 1, detected: motion.wave ?? 0, dancing: true,
    })))
  const results = replayWave(JSON.parse(JSON.stringify(frames)))
  assert.ok(results.includes(1) && results.includes(-1))
  assert.deepEqual(results, frames.map(f => f.detected))
  assert.ok(replayWave(frames.map(f => ({ ...f, points: frames[0].points }))).every(n => n === 0))
})

import { setupWaveTrace } from '../src/wave-trace.ts'

test('waits for tracking and offers a download even for a missed wave', async () => {
  const buttons: Record<string, any> = {}
  let tick = () => {}
  let downloads = 0
  const env = globalThis as any
  env.window = { setInterval(callback: () => void) { tick = callback; return 1 } }
  env.document = {
    getElementById(id: string) { return buttons[id] ??= {} },
    querySelector(id: string) { return buttons[id] ??= { removeAttribute() {}, click() { downloads++ } } },
  }
  try {
    const trace = setupWaveTrace(s => s, () => {})
    buttons['wave-positive'].onclick()
    tick()
    assert.equal(buttons['wave-label'].textContent, 'Waiting for pose')
    const start = performance.now() - 8100
    trace.beforeFrame(start)
    trace.capture(start, [{ x: .5, y: .5 }], 4/3, 1, 0, true)
    tick()
    const link = buttons['#wave-save']
    assert.equal(downloads, 1)
    assert.equal(link.hidden, false)
    assert.match(link.download, /^wave-\d+\.json$/)
    const data = await (await fetch(link.href)).json()
    assert.equal(data.frames[0].time, 0)
    assert.equal(data.frames[0].detected, 0)
    buttons['wave-close'].onclick()
  } finally {
    delete env.window
    delete env.document
  }
})

import { readFileSync } from 'node:fs'

test('six alternating passes in a camera trace trigger once each, including mirrored playback', () => {
  // Time in ms followed by [x, y, visibility] for MediaPipe joints 11–16.
  const rows: [number, ...number[][]][] = JSON.parse(readFileSync(
    new URL('./fixtures/wave-six-passes.json', import.meta.url), 'utf8'))
  for (const mirror of [false, true]) {
    const frames = rows.map(([time, ...arms]) => {
      const points = Array.from({length: 33}, () => ({x: 0, y: 0, visibility: 0}))
      arms.forEach(([x, y, visibility], i) => {
        points[11 + i] = {x: mirror ? 1 - x : x, y, visibility}
      })
      return {time, points, reset: time === 0, aspect: 4/3, sensitivity: 1.55, detected: 0, dancing: false}
    })
    const hits = replayWave(frames).flatMap((direction, i) => direction ? [{direction, time: frames[i].time}] : [])
    assert.deepEqual(hits.map(h => h.direction), mirror ? [1,-1,1,-1,1,-1] : [-1,1,-1,1,-1,1])
    const passes = [1800, 3100, 3950, 5300, 6200, 7600]
    hits.forEach((hit, i) => assert.ok(Math.abs(hit.time - passes[i]) < 250))
  }
})
