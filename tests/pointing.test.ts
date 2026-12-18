import { idlePair, idleTrail, idleShoulderLights, stepHorizontalEffects } from '../src/lighting.ts'
import assert from 'node:assert/strict'
import { it } from 'node:test'
import type { Point } from '../src/motion.ts'
import { frameMs, gesturePose } from '../src/gestures.ts'
import { MotionTracker } from '../src/motion.ts'
import { paletteHue, initialPointingColor, initialPointingControls, pointingAim, pointingColors,
  stepPointingColor, stepPointingControls, stepPointingLights } from '../src/pointing.ts'

function arm(pose: Point[], side: 0 | 1, shoulder: Point, elbow: Point, wrist: Point) {
  pose[11 + side] = shoulder
  pose[13 + side] = elbow
  pose[15 + side] = wrist
}

it('uses forearm direction and mirrors the target to match the camera preview', () => {
  const pose: Point[] = []
  arm(pose, 0, { x: 0.5, y: 0.45 }, { x: 0.5, y: 0.58 }, { x: 0.5, y: 0.35 })
  assert.deepEqual(pointingAim(pose, 19).centers, [9])
  pose[15].x = 0.65
  assert.deepEqual(pointingAim(pose, 19).centers, [3])
  pose[15].x = 0.35
  assert.deepEqual(pointingAim(pose, 19).centers, [15])
})

it('lights six bulbs for separate targets and three when targets overlap', () => {
  const pose: Point[] = []
  arm(pose, 0, { x: 0.5, y: 0.45 }, { x: 0.5, y: 0.55 }, { x: 0.8, y: 0.44 })
  arm(pose, 1, { x: 0.5, y: 0.45 }, { x: 0.5, y: 0.55 }, { x: 0.2, y: 0.44 })
  const levels = Array<number>(19).fill(0)
  assert.deepEqual(pointingAim(pose, 19).centers, [1, 17])
  assert.deepEqual(stepPointingLights(levels, [1, 17], 1000).flatMap((level, i) => level ? [i] : []), [0, 1, 2, 16, 17, 18])
  pose[16] = pose[15]
  assert.deepEqual(pointingAim(pose, 19).centers, [1])
  assert.equal(stepPointingLights(levels, [1], 1000).filter(Boolean).length, 3)
})

it('ignores lowered or untracked arms and fades all bulbs after tracking is lost', () => {
  const pose: Point[] = []
  arm(pose, 0, { x: 0.4, y: 0.4 }, { x: 0.4, y: 0.56 }, { x: 0.4, y: 0.7 })
  arm(pose, 1, { x: 0.6, y: 0.4 }, { x: 0.6, y: 0.5 }, { x: 0.6, y: 0.3, visibility: 0.2 })
  assert.deepEqual(pointingAim(pose, 19).centers, [])
  assert(stepPointingLights(Array<number>(19).fill(1), [], 1000).every(level => level === 0))
})

for (const effect of ['steady', 'span', 'dance'] as const)
for (const gesture of ['clap-and-spread', 'double-clap'] as const)
it(`routes ${gesture} in ${effect} in either camera direction`, () => {
  for (const mirrored of [false, true]) {
    const tracker = new MotionTracker({ shoulderSteps: false })
    let controls: typeof initialPointingControls = { ...initialPointingControls,
      dancing: effect === 'dance', pattern: effect === 'span' ? 'span' : 'steady' }
    let pair = idlePair
    let danceClaps = 0
    for (let time = 0; time < 4000; time += frameMs) {
      const pose = gesturePose(gesture, time, mirrored)
      const motion = tracker.update(pose, time, 4 / 3)
      controls = stepPointingControls(controls, pose, Boolean(motion.clap), time)
      if (controls.dancing) {
        const next = stepHorizontalEffects(idleTrail, pair, idleShoulderLights, 0,
          motion.pairVelocity ?? 0, frameMs, Boolean(motion.clap)).pair
        if (next.direction === -1 && pair.direction !== -1) danceClaps++
        pair = next
      }
    }
    assert.equal(controls.color.index, gesture === 'double-clap' ? 1 : 0)
    assert.equal(danceClaps > 0, effect === 'dance')
    assert.equal(controls.dancing ? 'dance' : controls.pattern, effect)
  }
})

it('ignores duplicate contacts and consumes both claps before starting another pair', () => {
  const first = stepPointingColor({ ...initialPointingColor, index: pointingColors.length - 1 }, true, 100)
  assert.equal(first.index, pointingColors.length - 1)
  assert.equal(stepPointingColor(first, true, 200), first)
  const changed = stepPointingColor(first, true, 550)
  assert.equal(changed.index, 0)
  const third = stepPointingColor(changed, true, 900)
  assert.equal(third.index, 0)
  assert.equal(stepPointingColor(third, true, 1800).index, 0)
  assert.equal(stepPointingColor(third, true, 1700).index, 1)
})

it('leaves a fading spark trail behind a moving target and clears it after release', () => {
  const dark = Array<number>(19).fill(0)
  const first = stepPointingLights(dark, [3], 150, 'spark')
  const moved = stepPointingLights(first, [7], 100, 'spark')
  assert(moved[3] > 0.5 && moved[3] < first[3])
  assert(moved[7] > 0.9)
  assert(stepPointingLights(moved, [], 1600, 'spark').every(level => level === 0))
})

it('sends a ripple away from one target in both directions', () => {
  const dark = Array<number>(19).fill(0)
  const first = stepPointingLights(dark, [9], 1000, 'ripple', 0)
  const outward = stepPointingLights(dark, [9], 1000, 'ripple', 470)
  assert(first[9] > 0.95 && first[5] === 0 && first[13] === 0)
  assert(outward[5] > 0.65 && outward[5] === outward[13])
  assert(outward[9] < outward[5])
})

it('sends the two-hand ripple back and forth between its targets', () => {
  const dark = Array<number>(19).fill(0)
  for (const [time, expected] of [[0, 3], [325, 9], [650, 15], [975, 9]] as const) {
    const levels = stepPointingLights(dark, [3, 15], 1000, 'ripple', time)
    assert.equal(levels.indexOf(Math.max(...levels)), expected)
    assert(levels[3] > 0 && levels[15] > 0)
    assert(levels[0] === 0 && levels[18] === 0)
  }
})

it('cycles once per overhead clap in both directions and ignores holds and slow closure', () => {
  for (const sign of [1, -1]) {
    let state = initialPointingControls
    function frame(time: number, gap: number, y = 0.1, visibility = 1) {
      const pose: Point[] = []
      pose[0] = { x: 0.5, y: 0.25 }
      for (const side of [0, 1] as const) {
        const dx = sign * (side ? 0.1 : -0.1)
        arm(pose, side, { x: 0.5 + dx, y: 0.4 }, { x: 0.5 + dx, y: 0.3 },
          { x: 0.5 + dx * gap, y, visibility })
      }
      state = stepPointingControls(state, pose, y === 0.1 && gap === 0.2, time)
    }
    frame(0, 0.2)
    frame(50, 1)
    frame(500, 0.2)
    frame(550, 1)
    frame(600, 0.1, 0.1, 0.2)
    frame(650, 0.2)
    frame(700, 1, 0.45)
    frame(750, -0.6, 0.45)
    assert.equal(state.pattern, 'steady')
    for (const [i, expected] of ['span', 'dance', 'steady', 'span', 'dance', 'steady'].entries()) {
      const t = 1000 + i * 800
      frame(t, 1)
      frame(t + 150, 0.2)
      assert.equal(state.dancing ? 'dance' : state.pattern, expected)
      frame(t + 600, 0.2)
      assert.equal(state.dancing ? 'dance' : state.pattern, expected)
      assert.equal(state.color.index, 0)
    }
  }
})

it('fills only the segment between two pointing targets in either order', () => {
  const dark = Array<number>(19).fill(0)
  const expected = Array.from({ length: 9 }, (_, index) => index + 4)
  for (const centers of [[4, 12], [12, 4]]) {
    const lights = stepPointingLights(dark, centers, 500, 'span')
    assert.deepEqual(lights.flatMap((level, index) => level ? [index] : []), expected)
  }
})

it('connects each anatomical hand to the opposite end regardless of where it points', () => {
  const dark = Array<number>(19).fill(0)
  const lit = (lights: number[]) => lights.flatMap((level, index) => level ? [index] : [])
  for (const side of [0, 1] as const) {
    const pose: Point[] = []
    arm(pose, side, { x: 0.5, y: 0.45 }, { x: 0.5, y: 0.58 }, { x: 0.5, y: 0.35 })
    const { centers, singleHand } = pointingAim(pose, 19, 'span')
    assert.deepEqual(centers, [9])
    assert.equal(singleHand, side === 0 ? 'left' : 'right')
    const lights = stepPointingLights(dark, centers, 500, 'span', 0, singleHand)
    assert.deepEqual(lit(lights), side === 0 ? [9, 10, 11, 12, 13, 14, 15, 16, 17, 18] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    assert.deepEqual(lit(stepPointingLights(lights, [], 500, 'span')), [])
  }
})

it('keeps both span targets when they coincide at an end bulb', () => {
  const pose: Point[] = []
  for (const side of [0, 1] as const) {
    arm(pose, side, { x: 0.5, y: 0.45 }, { x: 0.5, y: 0.55 }, { x: 0.8, y: 0.44 })
  }
  const { centers: targets, singleHand } = pointingAim(pose, 19, 'span')
  assert.equal(singleHand, undefined)
  assert.deepEqual(targets, [0, 0])
  const lights = stepPointingLights(Array<number>(19).fill(0), targets, 500, 'span', 0, singleHand)
  assert.deepEqual(lights.flatMap((level, index) => level ? [index] : []), [0])
})

it('preserves white and solid bulbs', () => {
  assert.equal(paletteHue(1, 0), paletteHue(1, 18))
  assert.equal(paletteHue(2, 1), null)
  assert.equal(paletteHue(3, 1), null)
  assert.notEqual(paletteHue(0, 0), paletteHue(0, 1))
})

it('lights a fresh pointer or ribbon within 66 ms and fades smoothly on release', () => {
  for (const pattern of ['steady', 'span'] as const) {
    for (const steps of [1, 2, 4]) {
      let levels = Array<number>(19).fill(0)
      for (let i = 0; i < steps; i++)
        levels = stepPointingLights(levels, pattern === 'span' ? [4, 12] : [8], 66 / steps, pattern)
      assert(levels[8] > .9 && levels[8] < 1)
      assert.equal(levels[0], 0)
      const released = stepPointingLights(levels, [], 50, pattern)
      assert(released[8] > .4 && released[8] < .55)
    }
  }
})
