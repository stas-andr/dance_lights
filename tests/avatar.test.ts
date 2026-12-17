import test from 'node:test'
import assert from 'node:assert/strict'
import { AvatarPose } from '../src/avatar.ts'

function camera(aspect = 1) {
  const pose = Array.from({length: 33}, () => ({ x: 0.5, y: 0.4, visibility: 0 }))
  for (const [i,x,y] of [[11,.6,.4],[12,.4,.4],[13,.7,.32],[15,.8,.24],[23,.62,.62],[24,.48,.62]]) {
    pose[i] = { x: .5 + (x - .5) / aspect, y, visibility: 1 }
  }
  return pose
}

test('avatar preserves camera side and forearm angle across aspect ratios', () => {
  for (const aspect of [0.75, 1, 16/9]) {
    const rig = new AvatarPose().update(camera(aspect), aspect)
    assert.ok(rig[16].x > rig[14].x && rig[16].y < rig[14].y)
    assert.ok(rig[15].y > rig[11].y)
    assert.ok(Math.abs((rig[14].y-rig[16].y)*480 / ((rig[16].x-rig[14].x)*640) - .8) < .001)
    assert.ok((rig[23].x + rig[24].x) / 2 > .5)
  }
})

test('lost tracking returns to rest and occluded arms stay attached', () => {
  const avatar = new AvatarPose()
  const points = camera()
  avatar.update(points, 1)
  points[13].visibility = 0
  const hidden = avatar.update(points, 1)
  assert.ok(hidden[16].y > hidden[12].y)
  assert.deepEqual(avatar.update([], 1), new AvatarPose().update([], 1))
})

test('crouch lowers shoulders while feet stay grounded', () => {
  const avatar = new AvatarPose()
  const points = camera()
  const standing = avatar.update(points, 1)
  points[27] = points[28] = {x: .5, y: .75, visibility: 1}
  const crouch = avatar.update(points, 1)
  assert.ok(crouch[11].y > standing[11].y)
  assert.equal(crouch[27].y, standing[27].y)
})
