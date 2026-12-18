import assert from 'node:assert/strict'
import { it } from 'node:test'
import { adjustDimmer, handLightLevel, shoulderLightLevel, idleShoulderLights, idlePair, idleTrail, initialIdleFade,
  initialRenderedBrightness, ledCount, pairLightLevel, sideLightLevel, stepShoulderLights, stepIdleFade, stepLightTrail, stepRenderedBrightness, wireWaveOffset } from '../src/lighting.ts'

it('bends the wire around the rainbow and mirrors the shape with the wave', () => {
  const right = { ...idleTrail, rainbow: true, position: 0.6, direction: 1, visibility: 1 }
  const left = { ...right, position: 0.4, direction: -1 }
  assert.equal(wireWaveOffset(0.4, idleTrail), 0)
  assert.equal(wireWaveOffset(0, right), 0)
  assert(Math.abs(wireWaveOffset(1, right)) < 1e-12)
  assert(wireWaveOffset(0.48, right) < -0.5)
  for (const x of [0.1, 0.25, 0.5, 0.7, 0.9]) {
    assert(Math.abs(wireWaveOffset(x, right) - wireWaveOffset(1 - x, left)) < 1e-12)
  }
})

it('moves in the direction of the hand and travels farther for faster sweeps', () => {
  const slow = stepLightTrail(idleTrail, 1, 100)
  const fast = stepLightTrail(idleTrail, 2, 100)
  assert(fast.position > slow.position && slow.position > 0)
  assert(stepLightTrail(idleTrail, -1, 100).position < 1)
  assert.deepEqual(stepLightTrail(idleTrail, 0.1, 100), idleTrail)
})

it('slows an already moving trail as the gesture slows and coasts after release', () => {
  const fast = stepLightTrail(idleTrail, 3.2, 50)
  let trail = fast
  for (let index = 0; index < 4; index++) trail = stepLightTrail(trail, 0.65, 50)
  assert(trail.speed < fast.speed * 0.65)
  const released = stepLightTrail(trail, 0, 50)
  assert(released.position > trail.position)
  assert(released.speed > 0 && released.speed <= trail.speed)
  trail = released
  for (let index = 0; index < 80 && trail.speed; index++) trail = stepLightTrail(trail, 0, 50)
  assert.equal(trail.speed, 0)
})

it('creates a smooth gradient with a longer tail behind the moving light', () => {
  const head = sideLightLevel(0.5, 0.5, 1, 1, 'left')
  const near = sideLightLevel(0.4, 0.5, 1, 1, 'left')
  const far = sideLightLevel(0.2, 0.5, 1, 1, 'left')
  const ahead = sideLightLevel(0.6, 0.5, 1, 1, 'left')
  assert(head > near && near > far && near > ahead)
})

it('draws the paired lights on both sides of their center', () => {
  const pair = { ...idlePair, position: 0.3, visibility: 1 }
  assert(pairLightLevel(0.2, pair, 1, 0.06) > pairLightLevel(0.5, pair, 1, 0.06))
  assert(Math.abs(pairLightLevel(0.2, pair, 1, 0.06) - pairLightLevel(0.8, pair, 1, 0.06)) < 1e-9)
})

it('lights the half mapped to the raised hand in either wiring order', () => {
  for (const side of ['left', 'right'] as const) {
    const hands = { left: side === 'left' ? 1 : 0, right: side === 'right' ? 1 : 0 }
    assert.equal(handLightLevel(0.25, hands, 1, side, 0.04), 1)
    assert.equal(handLightLevel(0.75, hands, 1, side, 0.04), 0.04)
  }
  assert.equal(handLightLevel(0.25, { left: 1, right: 0 }, 1, 'right', 0.04), 0.04)
  assert.equal(handLightLevel(0.75, { left: 1, right: 0 }, 1, 'right', 0.04), 1)
  for (const side of ['left', 'right'] as const) {
    assert(Array.from({ length: ledCount }, (_, index) =>
      handLightLevel(index / (ledCount - 1), { left: 1, right: 1 }, 1, side, 0.04)).every(level => level === 1))
  }
})

it('smoothly interpolates global brightness and both hands independently', () => {
  const rising = stepRenderedBrightness(initialRenderedBrightness, 0.8, 'left', 50)
  assert(rising.dimmer > initialRenderedBrightness.dimmer && rising.dimmer < 0.8)
  assert(rising.left > 0 && rising.left < 1)
  assert.equal(rising.right, 0)
  const switched = stepRenderedBrightness(rising, 0.1, 'right', 50)
  assert(switched.dimmer < rising.dimmer && switched.dimmer > 0.1)
  assert(switched.left < rising.left && switched.left > 0)
  assert(switched.right > 0 && switched.right < 1)
})

it('lights exactly three neighboring bulbs and respects the wiring direction', () => {
  const state = stepShoulderLights(idleShoulderLights, 1, 50)
  for (const [side, expected] of [['left', [9, 10, 11]], ['right', [7, 8, 9]]] as const) {
    const indices = Array.from({ length: ledCount }, (_, index) => index)
      .filter(index => shoulderLightLevel(index, state, 1, side, 0.04) > 0.45)
    assert.deepEqual(indices, expected)
  }
})

it('holds the previous position while a shoulder is raised and stops at the strip end', () => {
  let state = stepShoulderLights({ ...idleShoulderLights, center: ledCount - 3 }, 1, 50)
  state = stepShoulderLights(state, 1, 200)
  assert.equal(state.center, ledCount - 2)
  state = stepShoulderLights(state, 0, 150)
  assert.equal(stepShoulderLights(state, 1, 50).center, ledCount - 2)
  assert.equal(stepShoulderLights(state, -1, 50).center, ledCount - 3)
})

it('reverses the gradient in wiring order when the first LED is on the right', () => {
  assert.equal(
    sideLightLevel(0, 1, 1, 1, 'right'),
    sideLightLevel(1, 1, 1, 1, 'left'),
  )
})

it('ends the pass once the tail has cleared the strip', () => {
  const started = stepLightTrail(idleTrail, 3, 50)
  const finished = stepLightTrail({ ...started, position: 1.64 }, 0, 50)
  assert.equal(finished.visibility, 0)
  assert.equal(finished.speed, 0)
})

it('waits for a pause after a pass and rejects a short tracking spike', () => {
  const started = stepLightTrail(idleTrail, 3, 50)
  let trail = stepLightTrail({ ...started, position: 1.64 }, 0, 50)
  for (let index = 0; index < 10; index++) trail = stepLightTrail(trail, 2, 50)
  assert.equal(trail.speed, 0)
  for (let index = 0; index < 3; index++) trail = stepLightTrail(trail, 0, 50)
  trail = stepLightTrail(trail, 1, 50)
  assert.equal(trail.speed, 0)
  trail = stepLightTrail(trail, -3, 50)
  assert.equal(trail.direction, -1)
  assert(trail.speed > 0)
})

it('allows a deliberate return sweep immediately after either end of the strip', () => {
  for (const direction of [-1, 1]) {
    const started = stepLightTrail(idleTrail, direction * 3, 50)
    const position = direction > 0 ? 1.64 : -0.64
    let trail = stepLightTrail({ ...started, position }, -direction * 2, 50)
    assert.equal(trail.speed, 0)
    for (let index = 0; index < 2; index++) trail = stepLightTrail(trail, -direction * 2, 50)
    assert.equal(trail.speed, 0)
    trail = stepLightTrail(trail, -direction * 2, 50)
    assert.equal(trail.direction, -direction)
    assert(trail.speed > 0)
    assert(direction > 0 ? trail.position < 1 : trail.position > 0)
  }
})

it('keeps dimmer changes within range and ignores them during a trail', () => {
  assert.equal(adjustDimmer(0.5, 2, idleTrail), 1)
  assert.equal(adjustDimmer(0.5, -2, idleTrail), 0)
  assert.equal(adjustDimmer(0.5, 2, stepLightTrail(idleTrail, 2, 50)), 0.5)
})

it('fades after a pause and restores the light when motion resumes', () => {
  const briefPause = stepIdleFade(initialIdleFade, false, 600)
  assert.equal(briefPause.level, 1)
  let fade = briefPause
  for (let index = 0; index < 20; index++) fade = stepIdleFade(fade, false, 50)
  assert(fade.level < 0.2)
  for (let index = 0; index < 6; index++) fade = stepIdleFade(fade, true, 50)
  assert(fade.level > 0.95)
})

import { waitingLight } from '../src/lighting.ts'

it('moves the waiting highlight along the garland without blackouts or jumps', () => {
  for (let i = 0; i <= 20; i++) {
    const x = i / 20
    const time = x * 3600
    assert.ok(waitingLight(x, time, false) > .8)
    assert.ok(waitingLight(x, time + 1800, false) >= .16)
    assert.ok(waitingLight(x, time + 1800, false) < .2)
    assert.equal(waitingLight(x, time, true), waitingLight(x, time + 1800, true))
    assert.ok(Math.abs(waitingLight(x, 0, false) - waitingLight(x, 3600, false)) < 1e-10)
  }
})

it('brightens a confirmed hand quickly while retaining a gradual release', () => {
  const up = stepRenderedBrightness(initialRenderedBrightness, 0.8, 'left', 130)
  assert(up.left > .9)
  assert.equal(up.right, 0)
  const down = stepRenderedBrightness(up, 0.8, undefined, 100)
  assert(down.left > .4 && down.left < .5)
})
