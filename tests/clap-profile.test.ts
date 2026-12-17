import assert from 'node:assert/strict'
import { it } from 'node:test'
import { HandTravel, fitTravel } from '../src/clap-profile.ts'
import { gesturePose } from '../src/gestures.ts'
import { MotionTracker } from '../src/motion.ts'

it('requires both wrists to move together and rejects a near pass at different heights', () => {
  for (const kind of ['stationary', 'different heights', 'normal', 'double'] as const) {
    const tracker = new MotionTracker()
    let hits = 0
    for (let time = 0; time < 2400; time += 50) {
      const points = gesturePose(kind === 'double' ? 'double-clap' : 'clap-and-spread', time)
      if (kind === 'stationary') points[16].x = .53
      if (kind === 'different heights') points[16].y += .16
      if (tracker.update(points, time, 4 / 3, 1.55).clap) hits++
    }
    assert.equal(hits, kind === 'normal' ? 1 : kind === 'double' ? 2 : 0, kind)
  }
})

it('fits a threshold between sweeps and claps and rejects overlapping examples', () => {
  const threshold = fitTravel([.04,.12,.22], [.46,.52,.61])!
  assert.ok(threshold > .22 && threshold < .46)
  assert.equal(fitTravel([.04,.12,.42], [.46,.52,.61]), undefined)
  assert.equal(fitTravel([], []), undefined)
  const travel = new HandTravel()
  const start = gesturePose('clap-and-spread', 0)
  travel.update(start, 0, 4/3)
  const end = gesturePose('clap-and-spread', 900)
  assert.ok(travel.update(end, 300, 4/3)!.closing > threshold)
  assert.equal(travel.update(start, 800, 4/3)!.closing, 0)
})

import { setupHandTraining } from '../src/hand-training.ts'

it('exports one session with rejected attempts, four directed sweeps and three claps', async () => {
  let downloads = 0
  const nodes: Record<string, any> = { 'hand-save': { click() { downloads++ } } }
  const env = globalThis as any
  env.document = { getElementById(id: string) { return nodes[id] ??= {} } }
  try {
    const training = setupHandTraining(new MotionTracker(), text => text)
    training.begin()
    let time = 1000
    function attempt(hand: 'left' | 'right' | 'both', outward = false) {
      for (let ms = 0; ms <= 5500; ms += 50) {
        const pose = gesturePose('clap-and-spread', 0)
        const moving = gesturePose('clap-and-spread', Math.min(1000, Math.max(0, ms - 3000)))
        if (hand === 'both') {
          pose[15] = moving[15]
          pose[16] = moving[16]
          if (ms > 4300) {
            const spread = gesturePose('clap-and-spread', ms - 2600)
            pose[15] = spread[15]
            pose[16] = spread[16]
          }
        } else {
          const i = hand === 'left' ? 15 : 16
          pose[i].x = outward ? pose[i].x + gesturePose('clap-and-spread', 900)[i].x - moving[i].x : moving[i].x
        }
        training.update(pose, time, 4/3, 1.55)
        time += 50
      }
    }
    attempt('right')
    attempt('both')
    attempt('left')
    attempt('left')
    attempt('left', true)
    attempt('right')
    attempt('right', true)
    attempt('both')
    attempt('both')
    assert.equal(downloads, 0)
    attempt('both')
    assert.equal(downloads, 1)
    const link = nodes['hand-save']
    assert.equal(link.hidden, false)
    const data = await (await fetch(link.href)).json()
    URL.revokeObjectURL(link.href)
    assert.equal(data.attempts.length, 10)
    const accepted = data.attempts.filter((a: any) => a.result === 'accepted')
    assert.deepEqual(accepted.map((a: any) => a.expected.direction), ['in','out','in','out','clap','clap','clap'])
    assert.equal(accepted[0].frames[0].sensitivity, 1.55)
    assert.ok(accepted[4].frames.some((f: any) => f.detected.clap))
    assert.ok(data.fittedThreshold > 0)
    assert.equal(nodes['hand-task'].textContent, 'Training complete')
    assert.equal(training.running, false)
  } finally {
    delete env.document
  }
})
