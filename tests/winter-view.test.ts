import test from 'node:test'
import assert from 'node:assert/strict'
import { writeAlpha } from '../src/winter-view.ts'

test('winter matte clears background, feathers edges and keeps subject opaque', () => {
  const rgba = new Uint8ClampedArray(20).fill(255)
  writeAlpha(Float32Array.of(0, .15, .51, .85, 1), rgba)
  const alpha = rgba.filter((_, i) => i % 4 === 3)
  assert.deepEqual([...alpha.slice(0, 2)], [0, 0])
  assert.ok(Math.abs(alpha[2] - 127.5) < 1)
  assert.deepEqual([...alpha.slice(3)], [255, 255])
  writeAlpha(new Float32Array(5), rgba)
  assert.ok(rgba.every((v, i) => i % 4 !== 3 || v === 0))
})
