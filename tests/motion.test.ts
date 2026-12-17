import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { demoPose } from '../src/demo.ts'
import { MotionTracker } from '../src/motion.ts'

describe('MotionTracker', () => {
  it('estimates tempo from periodic motion with uneven frame intervals', () => {
    const tracker = new MotionTracker()
    let time = 0
    let result = tracker.update(demoPose(time), time)
    for (let index = 0; index < 100; index++) {
      time += index % 3 === 0 ? 33 : 52
      result = tracker.update(demoPose(time), time)
    }
    assert(result.bpm !== null && result.bpm > 112 && result.bpm < 128)
    assert(result.phase >= 0 && result.phase < 1)
  })

  it('keeps a stationary visible pose idle', () => {
    const tracker = new MotionTracker()
    const pose = demoPose(0)
    for (let time = 0; time < 2000; time += 50) {
      assert.deepEqual(tracker.update(pose, time), { intensity: 0, bpm: null, phase: 0 })
    }
  })

  it('clears tempo on pose loss or a frame gap', () => {
    const tracker = new MotionTracker()
    for (let time = 0; time <= 3000; time += 50) tracker.update(demoPose(time), time)
    assert.notEqual(tracker.update(demoPose(3050), 3050).bpm, null)
    assert.equal(tracker.update(demoPose(4000), 4000).bpm, null)
    assert.deepEqual(tracker.update([], 4050), { intensity: 0, bpm: null, phase: 0 })
  })

  it('reacts to arm motion when the camera cannot see the hips or legs', () => {
    const tracker = new MotionTracker()
    const first = demoPose(0).slice(0, 17)
    const second = first.map((point, index) => index === 15 ? { ...point, y: point.y - 0.08 } : point)
    tracker.update(first, 0)
    const result = tracker.update(second, 50)
    assert(result.intensity > 0.1)
    assert.equal(result.bpm, null)
  })

  it('ignores small wrist jitter', () => {
    const tracker = new MotionTracker()
    for (let index = 0; index < 40; index++) {
      const pose = demoPose(0)
      pose[15].x += index % 2 ? 0.002 : 0
      const motion = tracker.update(pose, index * 50)
      assert.equal(motion.sweep, undefined)
      assert.equal(motion.intensity, 0)
    }
  })

  it('keeps intensity at zero when a stationary skeleton jitters', () => {
    const tracker = new MotionTracker()
    for (let frame = 0; frame < 60; frame++) {
      const pose = demoPose(0).map((point, joint) => ({
        ...point,
        x: point.x + 0.004 * Math.sin(frame * 2 + joint),
        y: point.y + 0.004 * Math.cos(frame * 2 + joint),
      }))
      pose[0].x += frame % 2 ? 0.12 : 0
      const motion = tracker.update(pose, frame * 50, 4 / 3)
      assert.equal(motion.intensity, 0)
      assert.equal(motion.sweep, undefined)
    }
  })

  it('holds distinct sweep values at the left and right ends of a wave', () => {
    const tracker = new MotionTracker()
    const sample = (wristX: number, time: number) => {
      const pose = demoPose(0)
      pose[15].x = wristX
      return tracker.update(pose, time).sweep
    }
    sample(0.35, 0)
    sample(0.25, 50)
    sample(0.18, 100)
    const right = sample(0.18, 150)
    sample(0.34, 200)
    sample(0.48, 250)
    sample(0.58, 300)
    const left = sample(0.58, 350)
    assert(right !== undefined && right > 0.7)
    assert(left !== undefined && left < -0.7)
  })

  it('detects a rightward sweep that stays on the left side of the preview', () => {
    const tracker = new MotionTracker()
    for (const [index, x] of [0.8, 0.73, 0.65, 0.57].entries()) {
      const pose = demoPose(0)
      pose[15].x = x
      const motion = tracker.update(pose, index * 50)
      if (index === 3) assert((motion.sweepVelocity ?? 0) > 0.2)
    }
  })
})
