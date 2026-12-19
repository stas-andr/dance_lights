import { it } from 'node:test'
import assert from 'node:assert/strict'
import { characterArms, clapContact } from '../src/character-arms.ts'
import { AvatarPose } from '../src/avatar.ts'
import { gesturePose } from '../src/gestures.ts'
import { pointingLessons, pointingPracticeFrames } from '../src/pointing-practice.ts'
import type { Point } from '../src/motion.ts'

function render(raw: Point[], maiden: boolean, camera: boolean) {
  const pose = camera ? new AvatarPose().update(raw, 4/3) : raw
  const joint = (i: number) => ({ x: pose[i].x * 640, y: pose[i].y * 480 })
  const width = Math.abs(joint(12).x - joint(11).x)
  return { width, arms: characterArms(joint, width, maiden, clapContact(raw, 4/3)) }
}

it('keeps the passive hand down and rotates the sweeping forearm at a constant radius', () => {
  for (const mirrored of [false, true]) for (const maiden of [false, true]) {
    const active = mirrored ? 16 : 15
    const rest = mirrored ? 15 : 16
    const radii: number[] = []
    const positions: number[] = []
    for (let ms = 0; ms < 4000; ms += 50) {
      const raw = gesturePose('across-chest-sweep', ms, mirrored)
      assert.equal(clapContact(raw, 4/3), 0)
      const { arms, width } = render(raw, maiden, false)
      const elbow = arms[active - 2]
      assert(arms[rest].y > arms[rest-2].y)
      assert(arms[rest-2].y > arms[rest-4].y)
      radii.push(Math.hypot(arms[active].x - elbow.x, arms[active].y - elbow.y) / width)
      positions.push(arms[active].x)
    }
    assert(Math.max(...radii) - Math.min(...radii) < 1e-6)
    assert(Math.max(...positions) - Math.min(...positions) > 130)
    assert.equal(positions[0], positions.at(-1))
  }
})

it('brings mittens together at chest and overhead contact for demos and camera poses', () => {
  const overhead = pointingPracticeFrames(pointingLessons[3])[19].pose
  const chest = gesturePose('clap-and-spread', 1000)
  for (const raw of [overhead, chest]) {
    assert.equal(clapContact(raw, 4/3), 1)
    for (const camera of [false, true]) for (const maiden of [false, true]) {
      const { arms, width } = render(raw, maiden, camera)
      assert(Math.abs(arms[15].x - arms[16].x) < width * .16)
      assert.equal(arms[15].y, arms[16].y)
      assert.equal(arms[15].y < arms[11].y - width, raw === overhead)
    }
    const hidden = raw.slice()
    hidden[15] = { ...raw[15], visibility: 0 }
    assert.equal(clapContact(hidden, 4/3), 0)
  }
})
