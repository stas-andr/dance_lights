import assert from 'node:assert/strict'
import { it } from 'node:test'
import { bodyOutlineVisibility, overlaySampleHeight, overlaySampleWidth, PoseOverlayStabilizer } from '../src/pose-overlay.ts'

function frame(edge: number, exposure = 0) {
  const pixels = new Uint8ClampedArray(overlaySampleWidth * overlaySampleHeight * 4)
  for (let y = 0; y < overlaySampleHeight; y++) {
    for (let x = 0; x < overlaySampleWidth; x++) {
      const index = (y * overlaySampleWidth + x) * 4
      const light = (x < edge ? 65 : 165) + exposure
      pixels.set([light, light, light, 255], index)
    }
  }
  return pixels
}

it('holds landmarks on still video and moves them when the image moves', () => {
  const overlay = new PoseOverlayStabilizer()
  const first = { x: 0.5, y: 0.45 }
  const updated = { x: 0.53, y: 0.46 }
  assert.deepEqual(overlay.update([first], frame(48)), [first])
  assert.deepEqual(overlay.update([updated], frame(48)), [first])
  assert.deepEqual(overlay.update([updated], frame(48, 15)), [first])
  assert.deepEqual(overlay.update([updated], frame(51)), [updated])
  assert.deepEqual(overlay.update([], frame(48)), [])
  assert.deepEqual(overlay.update([first], frame(48)), [first])
})

it('hides detached feet and fingers when their knee or wrist is missing', () => {
  const pose = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }))
  pose[25].visibility = 0.2
  pose[16].visibility = 0.2
  const visible = bodyOutlineVisibility(pose)
  assert([25, 27, 29, 31, 16, 18, 20, 22].every(index => !visible[index]))
  assert([23, 26, 28, 30, 32, 12, 14, 15, 17].every(index => visible[index]))
})
