import assert from 'node:assert/strict'
import { it } from 'node:test'
import { replayGesture as replay } from '../src/gesture-replay.ts'
import { initialDimmer, ledCount, hipLightStrength, idleHipLights, stepHipLights } from '../src/lighting.ts'
import { frameCount, frameMs, gesturePose, gestures, gestureSequence } from '../src/gestures.ts'
import { MotionTracker } from '../src/motion.ts'
import { GesturePractice } from '../src/practice.ts'

it('checks for two complete responses before finishing each guided lesson', () => {
  for (const gesture of ['clap-and-spread', 'across-chest-sweep', 'vertical-lift', 'raise-both-in-order',
    'hip-weight-shift', 'arm-wave'] as const) {
    const practice = new GesturePractice(gesture, initialDimmer)
    const playback = replay(gesture, 1, false, { shoulderSteps: false })
    for (const repetitions of [1, 2]) {
      for (const frame of playback) {
        practice.advance({ ...frame, hands: frame.handLight.active, brightness: frame.dimmer })
      }
      if (gesture !== 'arm-wave') assert.equal(practice.repetitions, repetitions, gesture)
    }
    assert(practice.complete, gesture)
  }
})

it('counts a detected wave once even if several render frames reuse it', () => {
  const practice = new GesturePractice('arm-wave', initialDimmer)
  const playback = replay('arm-wave')
  const firstWave = playback.find(({ motion }) => motion.wave)!
  const frame = { ...firstWave, hands: firstWave.handLight.active, brightness: firstWave.dimmer }
  for (let i = 0; i < 5; i++) practice.advance(frame)
  assert.equal(practice.repetitions, 1)
  assert.equal(practice.complete, false)
})

it('requires both directions in the hip lesson', () => {
  const practice = new GesturePractice('hip-weight-shift', initialDimmer)
  for (const frame of replay('hip-weight-shift', 1, false, { shoulderSteps: false }).slice(0, 35)) {
    practice.advance({ ...frame, hands: frame.handLight.active, brightness: frame.dimmer })
  }
  assert(practice.hipSideDone('right'))
  assert(!practice.hipSideDone('left') && !practice.complete)
})

it('triggers equally on mirrored forearm sweeps with a fixed elbow', () => {
  const right = replay('forearm-right')
  const left = replay('forearm-left')
  const launch = right.findIndex(({ trail }) => trail.speed > 0)
  assert(launch >= 0)
  assert.equal(left.findIndex(({ trail }) => trail.speed > 0), launch)
  assert.equal(right[launch].trail.direction, 1)
  assert.equal(left[launch].trail.direction, -1)
})

it('reverses an active trail on a forearm counter-sweep', () => {
  const playback = replay('forearm-reverse')
  assert(playback.some(({ trail }) => trail.speed > 0 && trail.direction === 1))
  assert(playback.some(({ trail }, index) => index > 0 &&
    trail.direction === -1 && playback[index - 1].trail.direction === 1 && playback[index - 1].trail.speed > 0))
})

it('leaves the light steady for a small forearm adjustment', () => {
  assert(replay('forearm-small').every(({ trail, dimmer }) => trail.speed === 0 && dimmer === initialDimmer))
})

it('keeps the dimmer steady on an isolated vertical forearm lift', () => {
  for (const gesture of ['forearm-lift', 'vertical-arm-drift'] as const) {
    for (const mirrored of [false, true]) {
      assert(replay(gesture, 1, mirrored).every(({ trail, dimmer }) => trail.speed === 0 && dimmer === initialDimmer))
    }
  }
})

it('brings two light spots to the middle on a clap and sends them to the ends on a spread', () => {
  const playback = replay('clap-and-spread')
  const inward = playback.filter(({ pair }) => pair.visibility >= 0.1 && pair.direction < 0)
  const outward = playback.filter(({ pair }) => pair.visibility >= 0.1 && pair.direction > 0)
  assert.equal(inward[0]?.pair.position, 0.5)
  assert(inward.some(({ pair }) => pair.position === 0))
  assert.equal(outward[0]?.pair.position, 0)
  assert(outward.some(({ pair }) => pair.position >= 0.48))
  assert(playback.every(({ trail, dimmer }) => trail.speed === 0 && dimmer === initialDimmer))
})

it('starts the inward effect on the first frame of confirmed hand closure', () => {
  const playback = replay('clap-and-spread')
  const close = playback.findIndex(({ pose }, index) => index >= 10 &&
    Math.abs(pose[15].x - pose[16].x) <= Math.abs(pose[11].x - pose[12].x) * 0.5)
  assert(close >= 0)
  assert.equal(playback.findIndex(({ pair }) => pair.visibility > 0 && pair.direction < 0), close)
})

it('runs the trail for a short cross-chest sweep and rejects false claps during overlap', () => {
  for (const gesture of ['across-chest-sweep', 'across-chest-jitter', 'across-chest-occlusion'] as const) {
    for (const mirrored of [false, true]) {
      const playback = replay(gesture, 1, mirrored, { shoulderSteps: false })
      const firstDirection = mirrored ? 1 : -1
      assert.equal(playback.find(({ trail }) => trail.speed > 0)?.trail.direction, firstDirection)
      assert(playback.some(({ trail }) => trail.speed > 0 && trail.direction === -firstDirection))
      assert(playback.every(({ motion, pair }) => !motion.clap && pair.visibility === 0))
    }
  }
})

it('keeps the elbow and wrist visibly separated throughout the demo sweep', () => {
  for (const mirrored of [false, true]) {
    const [elbowIndex, wristIndex] = mirrored ? [14, 16] : [13, 15]
    for (const { pose } of replay('across-chest-sweep', 1, mirrored)) {
      const [elbow, wrist] = [pose[elbowIndex], pose[wristIndex]]
      assert(Math.hypot(wrist.x - elbow.x, (wrist.y - elbow.y) * 0.75) >= 0.15)
    }
  }
})

it('lets either arm start and reverse a sweep while the hips are still shifted', () => {
  for (const mirrored of [false, true]) {
    const playback = replay('sweep-during-weight-shift', 1, mirrored, { shoulderSteps: false })
    const direction = mirrored ? 1 : -1
    const hip = playback.findIndex(({ hipLights }) => hipLights.launched !== 0)
    const launch = playback.findIndex(({ trail }) => trail.speed > 0)
    assert(hip >= 0 && launch > hip)
    assert(playback[launch].motion.hipStep, 'The hips are still shifted when the arm launches the trail')
    assert.equal(playback[launch].trail.direction, direction)
    assert(playback.some(({ motion, trail }) => motion.hipStep && trail.speed > 0 && trail.direction === -direction))
  }
})

it('detects both hands independently just above shoulder height', () => {
  const tracker = new MotionTracker()
  const pose = gesturePose('raise-left-and-right', 0)
  tracker.update(pose, 0, 4 / 3)
  pose[15].y = pose[11].y - 0.035
  assert.equal(tracker.update(pose, 50, 4 / 3).raisedHand, 'left')
  pose[16].y = pose[12].y - 0.035
  assert.equal(tracker.update(pose, 100, 4 / 3).raisedHand, 'both')
})

it('sends a rainbow in both directions for ordered arm waves', () => {
  const playback = replay('arm-wave')
  assert.deepEqual(playback.flatMap(({ motion }) => motion.wave ? [motion.wave] : []), [1, -1])
  assert(playback.some(({ trail }) => trail.rainbow && trail.position > 0.7 && trail.direction === 1))
  assert(playback.some(({ trail }) => trail.rainbow && trail.position < 0.3 && trail.direction === -1))
  for (const gesture of ['clap-and-spread', 'raise-left-and-right', 'forearm-right'] as const) {
    assert(replay(gesture).every(({ trail }) => !trail.rainbow), gesture)
  }
})

it('recognizes an overlapping arm wave even when a wrist rises above the shoulder', () => {
  for (const mirrored of [false, true]) {
    const playback = replay('arm-wave-above-shoulders', 1, mirrored, { shoulderSteps: false })
    const releases = playback.filter(({ motion }) => motion.wave)
    assert.deepEqual(releases.map(({ motion }) => motion.wave), mirrored ? [-1, 1] : [1, -1])
    assert(releases.every(({ trail }) => trail.rainbow && trail.visibility === 1))
    const first = playback.indexOf(releases[0])
    assert(playback.slice(first - 6, first + 1).some(({ motion }) => motion.raisedHand))
  }
  for (const gesture of ['raise-both-in-order', 'raise-both-together'] as const) {
    assert(replay(gesture).every(({ trail }) => !trail.rainbow))
  }
})

it('recognizes a wave in both directions when one wrist goes beyond the frame', () => {
  for (const mirrored of [false, true]) {
    const playback = replay('arm-wave-cropped', 1, mirrored, { shoulderSteps: false })
    const releases = playback.filter(({ motion }) => motion.wave)
    assert.deepEqual(releases.map(({ motion }) => motion.wave), mirrored ? [-1, 1] : [1, -1])
    assert(releases.every(({ trail }) => trail.rainbow && trail.visibility === 1))
  }
})

it('recognizes the recorded style of wave from the alternating elbow heights', () => {
  for (const mirrored of [false, true]) {
    const playback = replay('arm-wave-transfer', 1, mirrored, { shoulderSteps: false })
    const releases = playback.filter(({ motion }) => motion.wave)
    assert.deepEqual(releases.map(({ motion }) => motion.wave), mirrored ? [-1, 1] : [1, -1])
    assert(releases.every(({ trail }) => trail.rainbow && trail.visibility === 1))
    assert(playback.every(({ trail, pair }) => (!trail.speed || trail.rainbow) && !pair.visibility))
  }
})

it('keeps a one-handed swipe on the single-trail path', () => {
  const playback = replay('forearm-right')
  assert(playback.some(({ trail }) => trail.speed > 0))
  assert(playback.every(({ pair }) => pair.visibility === 0))
})

it('lights only the raised hand’s half and clears it when lowered', () => {
  const playback = replay('raise-left-and-right')
  assert.equal(playback[19].handLight.active, 'left')
  assert.equal(playback[38].handLight.active, undefined)
  assert.equal(playback[55].handLight.active, 'right')
  assert.equal(playback.at(-1)!.handLight.active, undefined)
  for (const index of [19, 38, 55, playback.length - 1]) {
    assert.equal(playback[index].dimmer, initialDimmer, `frame ${index}`)
  }
  assert(playback.every(({ dimmer }) => dimmer === initialDimmer), 'The full string flashed before the raised hand was confirmed')
  assert(playback.every(({ trail, pair }) => trail.speed === 0 && pair.visibility === 0))
  assert(replay('clap-and-spread').every(({ handLight }) => !handLight.active))
})

it('lights the two halves independently when hands are raised and lowered in order', () => {
  const playback = replay('raise-both-in-order')
  assert.equal(playback[18].handLight.active, 'left')
  assert.equal(playback[34].handLight.active, 'both')
  assert.equal(playback[48].handLight.active, 'right')
  assert.equal(playback[68].handLight.active, undefined)
  const states = playback.map(({ handLight }) => handLight.active)
  assert.deepEqual(states.filter((state, index) => index === 0 || state !== states[index - 1]),
    [undefined, 'left', 'both', 'right', undefined])
  assert(playback.every(({ dimmer }) => dimmer === initialDimmer))
})

it('lights both halves in order when the right hand leads', () => {
  const playback = replay('raise-both-in-order', 1, true)
  const states = playback.map(({ handLight }) => handLight.active)
  assert.deepEqual(states.filter((state, index) => index === 0 || state !== states[index - 1]),
    [undefined, 'right', 'both', 'left', undefined])
  assert(playback.every(({ dimmer, trail, pair }) => dimmer === initialDimmer && trail.speed === 0 && pair.visibility === 0))
})

it('lights both halves together on a simultaneous raise and restores the background on lowering', () => {
  const playback = replay('raise-both-together')
  const states = playback.map(({ handLight }) => handLight.active)
  assert.deepEqual(states.filter((state, index) => index === 0 || state !== states[index - 1]),
    [undefined, 'both', undefined])
  assert(playback.every(({ dimmer, trail, pair }) => dimmer === initialDimmer && trail.speed === 0 && pair.visibility === 0))
})

for (const gesture of gestures) {
  it(`matches the original timing and mirrors the light output for ${gesture}`, () => {
    const original = replay(gesture)
    const mirrored = replay(gesture, 1, true)
    for (const [index, first] of original.entries()) {
      const second = mirrored[index]
      const context = `frame ${index}`
      const hand = first.handLight.active
      assert.equal(second.handLight.active, hand === 'left' ? 'right' : hand === 'right' ? 'left' : hand, context)
      assert(Math.abs(first.dimmer - second.dimmer) < 1e-8, `${context}: dimmer`)
      assert(Math.abs(first.renderedBrightness.dimmer - second.renderedBrightness.dimmer) < 1e-8, `${context}: rendered dimmer`)
      assert(Math.abs(first.renderedBrightness.left - second.renderedBrightness.right) < 1e-8, `${context}: rendered left hand`)
      assert(Math.abs(first.renderedBrightness.right - second.renderedBrightness.left) < 1e-8, `${context}: rendered right hand`)
      assert(Math.abs(first.idleFade.level - second.idleFade.level) < 1e-8, `${context}: idle fade`)
      assert(Math.abs(first.pair.position - second.pair.position) < 1e-8, `${context}: pair position`)
      assert(Math.abs(first.pair.visibility - second.pair.visibility) < 1e-8, `${context}: pair visibility`)
      if (first.pair.visibility > 0) assert.equal(first.pair.direction, second.pair.direction, `${context}: pair opening or closing`)
      assert.equal(Boolean(first.trail.speed), Boolean(second.trail.speed), `${context}: trail active`)
      if (first.trail.speed) {
        assert.equal(second.trail.direction, -first.trail.direction, `${context}: trail direction`)
        assert.equal(first.trail.rainbow, second.trail.rainbow, `${context}: rainbow effect`)
        assert(Math.abs(first.trail.position + second.trail.position - 1) < 1e-8, `${context}: trail position`)
        assert(Math.abs(first.trail.visibility - second.trail.visibility) < 1e-8, `${context}: trail visibility`)
      }
      assert.equal(first.hipLights.launched, -second.hipLights.launched || 0)
      assert.equal(first.hipLights.pulses.length, second.hipLights.pulses.length)
      for (const [pulseIndex, pulse] of first.hipLights.pulses.entries()) {
        const mirroredPulse = second.hipLights.pulses[pulseIndex]
        assert.equal(pulse.direction, -mirroredPulse.direction)
        assert.equal(pulse.speed, mirroredPulse.speed)
        assert(Math.abs(pulse.position + mirroredPulse.position - 1) < 1e-8)
      }
      assert.equal(first.shoulderLights.visible, second.shoulderLights.visible, `${context}: step lights visible`)
      if (first.shoulderLights.visible) {
        assert.equal(first.shoulderLights.center + second.shoulderLights.center, ledCount - 1, `${context}: step light position`)
        assert.equal(first.shoulderLights.radius, second.shoulderLights.radius, `${context}: step light count`)
      }
    }
  })
}

it('launches the lights for a slow one-arm sweep in either direction without changing brightness', () => {
  for (const mirrored of [false, true]) {
    const playback = replay('forearm-slow', 1, mirrored)
    const launch = playback.find(({ trail }) => trail.speed > 0)
    assert.equal(launch?.trail.direction, mirrored ? -1 : 1)
    assert(playback.every(({ dimmer }) => dimmer === initialDimmer))
  }
})

it('launches and reverses a sweep even with an already raised hand', () => {
  for (const mirrored of [false, true]) {
    const playback = replay('raised-arm-sweep', 1, mirrored, { shoulderSteps: false })
    assert(playback.slice(0, 19).every(({ trail }) => trail.speed === 0), 'Raising the hand should not launch a sweep')
    const first = playback.find(({ trail }) => trail.speed > 0)
    const direction = mirrored ? -1 : 1
    assert.equal(first?.trail.direction, direction)
    assert.equal(first?.handLight.active, mirrored ? 'right' : 'left')
    assert(playback.some(({ trail, motion }) => trail.speed > 0 && trail.direction === -direction && motion.raisedHand))
  }
})

it('currently leaves the lights unchanged for isolated hand rotation and short wrist flicks', () => {
  for (const gesture of ['wrist-pivot', 'wrist-flick-right', 'wrist-flick-left'] as const) {
    assert(replay(gesture).every(({ trail, dimmer }) => trail.speed === 0 && dimmer === initialDimmer), gesture)
  }
})

it('reacts in Brightness mode when only the head moves', () => {
  assert(replay('head-turn').some(({ motion }) => motion.intensity > 0.08))
})

it('does not send a trail when only the head moves sideways', () => {
  assert(replay('head-turn').every(({ trail }) => trail.speed === 0))
})

it('moves the three lights one step for each shoulder raise and stays put while held', () => {
  const playback = replay('shoulder-step')
  const centers = playback.map(({ shoulderLights }) => shoulderLights.center)
    .filter((center, index, values) => index === 0 || center !== values[index - 1])
  assert.deepEqual(centers, [9, 10, 9])
  assert(playback.every(({ trail }) => trail.speed === 0))
  assert(replay('head-turn').every(({ shoulderLights }) => !shoulderLights.visible))
  assert(replay('vertical-body-drift').every(({ shoulderLights }) => !shoulderLights.visible))
  assert(replay('body-sway').every(({ shoulderLights }) => !shoulderLights.visible))
  assert(replay('stationary-jitter').every(({ shoulderLights }) => !shoulderLights.visible))
})

it('ignores stationary jitter at increased sensitivity', () => {
  assert(replay('stationary-jitter', 1.6).every(({ shoulderLights, trail, pair }) =>
    !shoulderLights.visible && !trail.speed && pair.visibility === 0))
})

it('sends one hip pulse per shift and clears it while the hip remains held', () => {
  const playback = replay('hip-step')
  assert.deepEqual(playback.map(({ hipLights }) => hipLights.launched).filter(Boolean), [1, -1])
  assert(playback.every(({ shoulderLights }) => !shoulderLights.visible))
  assert(replay('vertical-body-drift').every(({ motion }) => !motion.hipStep))
})

it('launches three distinct hip pulses, speeds up the third, and fades all of them while held', () => {
  for (const mirrored of [false, true]) {
    const playback = replay('hip-combo', 1, mirrored, { shoulderSteps: false })
    const launches = playback.filter(({ hipLights }) => hipLights.launched)
    const direction = mirrored ? -1 : 1
    assert.deepEqual(launches.map(({ hipLights }) => hipLights.launched), [direction, direction, direction])
    assert.deepEqual(launches.map(({ hipLights }) => hipLights.combo), [1, 2, 3])
    assert(launches[1].hipLights.pulses.length >= 2)
    assert(launches[2].hipLights.pulses.at(-1)!.speed > launches[1].hipLights.pulses.at(-1)!.speed)
    assert(playback.every(({ trail, pair }) => !trail.speed && !pair.visibility))
    assert.equal(playback.at(-1)!.motion.hipStep, direction)
    assert.equal(playback.at(-1)!.hipLights.pulses.length, 0)
  }
})

it('resets the hip combo on direction changes, pauses, or a competing gesture', () => {
  const first = stepHipLights(idleHipLights, 1, 50, false)
  const opposite = stepHipLights(first, -1, 500, false)
  assert.equal(opposite.combo, 1)
  const paused = stepHipLights(opposite, 0, 1650, false)
  assert.equal(stepHipLights(paused, -1, 50, false).combo, 1)
  const blocked = stepHipLights(first, 1, 50, true)
  assert.equal(blocked.pulses.length, 0)
  assert.equal(stepHipLights(blocked, 1, 50, false).launched, 0)
})

it('does not mistake a hip shift with fixed wrists for running lights at 160%', () => {
  for (const mirrored of [false, true]) {
    const playback = replay('hip-step', 1.6, mirrored, { shoulderSteps: false })
    assert(playback.every(({ trail, pair }) => !trail.speed && !pair.visibility))
    const directions = new Set(playback.map(({ motion }) => motion.hipStep).filter(Boolean))
    assert.deepEqual(directions, new Set([1, -1]))
  }
})

it('keeps the hip pulse when shoulders and hips tilt around relaxed wrists', () => {
  for (const sensitivity of [1, 1.6]) {
    for (const mirrored of [false, true]) {
      const playback = replay('hip-rock-relaxed-arms', sensitivity, mirrored, { shoulderSteps: false })
      assert.deepEqual(new Set(playback.flatMap(({ motion }) => motion.hipStep ? [motion.hipStep] : [])), new Set([1, -1]))
      assert(playback.every(({ trail, pair }) => !trail.speed && !pair.visibility))
    }
  }
})

it('peaks on the side of the hip movement in either camera direction', () => {
  for (const mirrored of [false, true]) {
    const playback = replay('hip-step', 1, mirrored, { shoulderSteps: false })
    const onset = playback.findIndex(({ hipLights }) => hipLights.launched !== 0)
    const { hipLights } = playback[onset + 6]
    assert(hipLightStrength(mirrored ? 0.25 : 0.75, hipLights) > 0.75)
    assert.equal(hipLightStrength(mirrored ? 0.75 : 0.25, hipLights), 0)
  }
})

it('recognizes the deliberate arm sweep in the combined hip and hand trace', () => {
  for (const mirrored of [false, true]) {
    const playback = replay('hip-with-passive-hands', 1, mirrored, { shoulderSteps: false })
    const launch = playback.findIndex(({ trail }) => trail.speed > 0)
    assert(launch * frameMs >= 2880)
    assert.equal(playback[launch].trail.direction, mirrored ? -1 : 1)
  }
})

it('recognizes both deliberate hip shifts in the combined trace at 100%', () => {
  const playback = replay('hip-with-passive-hands', 1, false, { shoulderSteps: false })
  assert.deepEqual(new Set(playback.map(({ motion }) => motion.hipStep).filter(Boolean)), new Set([1, -1]))
})

it('does not launch a trail from the passive wrist return at 160%', () => {
  const playback = replay('hip-with-passive-hands', 1.6, false, { shoulderSteps: false })
  assert(playback.every(({ trail }, index) => index * frameMs >= 2880 || trail.speed === 0))
})

it('runs all active gestures in sequence without unintended effects at 100%, 130%, and 160%', () => {
  for (const sensitivity of [1, 1.3, 1.6]) {
    for (const mirrored of [false, true]) {
      const playback = replay('all-gestures', sensitivity, mirrored, { shoulderSteps: false })
      let cursor = 0
      const [hips, swipe, clap, raised, dimmer, wave] = gestureSequence.map(({ duration }) => {
        const segment = playback.slice(cursor, cursor + duration / frameMs)
        cursor += segment.length
        return segment
      })
      const right = mirrored ? -1 : 1
      assert.deepEqual(new Set(hips.map(({ motion }) => motion.hipStep).filter(Boolean)), new Set([right, -right]))
      assert.deepEqual(hips.map(({ hipLights }) => hipLights.launched).filter(Boolean), [right, -right])
      assert([...swipe, ...clap, ...raised, ...dimmer, ...wave].every(({ hipLights }) => !hipLights.pulses.length))
      const firstSweep = hips.findIndex(({ trail }) => trail.speed > 0)
      assert(firstSweep * frameMs >= 3330)
      assert(hips[firstSweep].trail.direction === right)
      assert(swipe.some(({ trail }) => trail.speed > 0 && trail.direction === -right && !trail.rainbow))
      const contact = clap.findIndex(({ motion }) => motion.clap)
      assert(contact >= 0)
      assert.equal(clap[contact].pair.direction, -1)
      assert(clap.slice(contact).every(({ trail }) => trail.speed === 0))
      assert(clap.slice(contact).some(({ pair }) => pair.direction === 1 && pair.visibility > 0.1))
      assert.deepEqual([...new Set(raised.map(({ handLight }) => handLight.active).filter(Boolean))],
        mirrored ? ['right', 'both', 'left'] : ['left', 'both', 'right'])
      assert.equal(raised.at(-1)?.handLight.active, undefined)
      const lowest = Math.min(...dimmer.map(frame => frame.dimmer))
      assert(lowest < dimmer[0].dimmer - 0.15)
      assert(dimmer.at(-1)!.dimmer > lowest + 0.15)
      assert.deepEqual(wave.flatMap(({ motion }) => motion.wave ? [motion.wave] : []), [right, -right])
      assert(wave.every(({ trail }) => !trail.speed || trail.rainbow))
      assert(playback.every(({ trail, pair }) => !trail.speed || pair.visibility < 0.01))
      assert([...raised, ...dimmer].every(({ trail, pair }) => !trail.speed && pair.visibility < 0.01))
      assert([...hips, ...swipe, ...clap, ...raised, ...wave].every(frame => Math.abs(frame.dimmer - initialDimmer) < 0.005))
      assert([...swipe, ...clap, ...raised, ...dimmer, ...wave].every(({ motion }) => !motion.hipStep))
    }
  }
})

it('keeps hip steps active when shoulder steps are switched off', () => {
  const options = { shoulderSteps: false }
  assert(replay('shoulder-step', 1, false, options).every(({ motion, shoulderLights }) =>
    !motion.shoulderStep && !shoulderLights.visible))
  assert(replay('hip-occlusion', 1, false, options).some(({ hipLights }) => hipLights.launched))
})

it('recognizes a slow hip-led weight transfer even when the shoulders follow', () => {
  for (const mirrored of [false, true]) {
    const playback = replay('hip-weight-shift', 1, mirrored)
    const direction = mirrored ? -1 : 1
    assert.deepEqual(playback.map(({ hipLights }) => hipLights.launched).filter(Boolean), [direction, -direction])
    assert(playback.every(({ trail }) => trail.speed === 0), 'A hip shift should not start a full-width trail first')
  }
  assert(replay('body-sway').every(({ motion }) => !motion.hipStep))
})

it('keeps detecting a subtle hip shift if one tracked hip briefly disappears', () => {
  const playback = replay('hip-occlusion')
  assert.deepEqual(playback.map(({ hipLights }) => hipLights.launched).filter(Boolean), [1, -1])
  assert(playback.some(({ pose, motion }) => pose[24].visibility === 0.2 && motion.hipStep))
})

it('sends a hip pulse for a small hip shift at a distance when the shoulders follow', () => {
  for (const mirrored of [false, true]) {
    const playback = replay('hip-distant', 1, mirrored, { shoulderSteps: false })
    const direction = mirrored ? -1 : 1
    assert.deepEqual(playback.map(({ hipLights }) => hipLights.launched).filter(Boolean), [direction, -direction])
    assert(playback.every(({ trail }) => !trail.speed))
  }
})

it('shows the hip lights when a weight transfer follows a head movement', () => {
  for (const mirrored of [false, true]) {
    const playback = replay('hip-after-lean', 1, mirrored, { shoulderSteps: false })
    const hip = playback.findIndex(({ motion }) => motion.hipStep)
    assert(hip >= 0)
    assert(playback.every(({ trail }) => trail.speed === 0))
    assert.equal(playback[hip].hipLights.launched, mirrored ? -1 : 1)
  }
})

it('follows hip motion relative to the shoulders and ignores rigid sideways translation', () => {
  for (const mirrored of [false, true]) {
    const leading = replay('hip-leads-shoulders', 1, mirrored, { shoulderSteps: false })
    const first = leading.find(({ motion }) => motion.hipStep)
    assert.equal(first?.motion.hipStep, mirrored ? -1 : 1)
    assert.equal(first?.hipLights.launched, mirrored ? -1 : 1)
    assert(leading.every(({ motion }) => !motion.hipStep || motion.hipStep === first?.motion.hipStep))
    const together = replay('hips-and-shoulders-together', 1, mirrored, { shoulderSteps: false })
    assert(together.every(({ motion, shoulderLights }) => !motion.hipStep && !shoulderLights.visible))
  }
})

it('follows the sideways shift of the hip midpoint and ignores symmetrical hip motion', () => {
  for (const mirrored of [false, true]) {
    const playback = replay('hip-angle-race', 1, mirrored, { shoulderSteps: false })
    const step = playback.findIndex(({ motion }) => motion.hipStep)
    assert(step >= 0 && step * frameMs < 1230)
    const direction = mirrored ? -1 : 1
    assert.equal(playback[step].motion.hipStep, direction)
    assert.equal(playback[step].hipLights.launched, direction)
    assert(playback.every(({ motion }) => !motion.hipStep || motion.hipStep === direction))
    assert(replay('hip-equal-angles', 1, mirrored).every(({ motion }) => !motion.hipStep))
  }
  assert(replay('hip-symmetric-compression').every(({ motion }) => !motion.hipStep))
})

it('uses the same direction for narrower, equal, and wider hips', () => {
  for (const hipWidth of [0.12, 0.18, 0.24]) {
    for (const mirrored of [false, true]) {
      const tracker = new MotionTracker({ shoulderSteps: false })
      let gesture
      for (let frame = 0; frame < frameCount && !gesture; frame++) {
        const time = frame * frameMs
        const pose = gesturePose('hip-step', time, mirrored)
        const center = (pose[23].x + pose[24].x) / 2
        const firstSide = Math.sign(pose[23].x - pose[24].x)
        pose[23].x = center + firstSide * hipWidth / 2
        pose[24].x = center - firstSide * hipWidth / 2
        const motion = tracker.update(pose, time, 4 / 3, 1)
        if (motion.hipStep) gesture = motion
      }
      assert.equal(gesture?.hipStep, mirrored ? -1 : 1)
    }
  }
})

it('responds to smaller sideways hip movements at higher sensitivity', () => {
  for (const [sensitivity, scale] of [[1, 1.15], [1.6, 0.8]]) {
    for (const mirrored of [false, true]) {
      const tracker = new MotionTracker({ shoulderSteps: false })
      let step = 0
      for (let frame = 0; frame < frameCount && !step; frame++) {
        const time = frame * frameMs
        const pose = gesturePose('hip-angle-race', time, mirrored)
        for (const hip of [23, 24]) {
          const shoulder = pose[hip - 12]
          pose[hip].x = shoulder.x + (pose[hip].x - shoulder.x) * scale
        }
        step = tracker.update(pose, time, 4 / 3, sensitivity).hipStep ?? 0
      }
      assert.equal(step, mirrored ? -1 : 1)
    }
  }
})

it('uses resting hip width even if the observed hip width shrinks during the gesture', () => {
  for (const restingWidth of [0.12, 0.24]) {
    for (const mirrored of [false, true]) {
      const tracker = new MotionTracker({ shoulderSteps: false })
      const steps = new Set<number>()
      for (let time = 0; time <= 1000; time += frameMs) {
        const pose = gesturePose('hip-step', 0, mirrored)
        const progress = Math.max(0, Math.min(1, (time - 300) / 180))
        const direction = mirrored ? -1 : 1
        const center = (pose[23].x + pose[24].x) / 2 - direction * 0.034 * progress
        const width = time > 300 ? 0.12 : restingWidth
        const side = Math.sign(pose[23].x - pose[24].x)
        pose[23].x = center + side * width / 2
        pose[24].x = center - side * width / 2
        const { hipStep } = tracker.update(pose, time, 4 / 3, 1)
        if (hipStep) steps.add(hipStep)
      }
      assert.deepEqual([...steps], restingWidth === 0.12 ? [mirrored ? -1 : 1] : [])
    }
  }
})

it('requires 16% of resting hip width at 100% on either side', () => {
  for (const direction of [1, -1]) {
    for (const fraction of [0.15, 0.19]) {
      const tracker = new MotionTracker({ shoulderSteps: false })
      const steps = new Set<number>()
      for (let time = 0; time <= 1000; time += frameMs) {
        const pose = gesturePose('hip-step', 0)
        const progress = Math.max(0, Math.min(1, (time - 300) / 350))
        const shift = Math.abs(pose[24].x - pose[23].x) * fraction * progress * direction
        for (const hip of [23, 24]) pose[hip].x -= shift
        const { hipStep } = tracker.update(pose, time, 4 / 3, 1)
        if (hipStep) steps.add(hipStep)
      }
      assert.deepEqual([...steps], fraction > 0.16 ? [direction] : [])
    }
  }
})

it('does not issue a hip step when the first pose is stationary off center', () => {
  const pose = gesturePose('hip-step', 0)
  for (const hip of [23, 24]) pose[hip].x -= 0.03
  const tracker = new MotionTracker({ shoulderSteps: false })
  for (let time = 0; time <= 1000; time += frameMs) {
    assert.equal(tracker.update(pose, time, 4 / 3, 1).hipStep, undefined)
  }
})

it('detects the same subtle shoulder raises in a near and a distant pose', () => {
  for (const scale of [1, 0.5, 0.15, 0.12]) {
    const tracker = new MotionTracker()
    const detected: number[] = []
    for (let frame = 0; frame < frameCount; frame++) {
      const pose = gesturePose('shoulder-step', frame * frameMs)
      for (const index of [11, 12]) pose[index].y = 0.34 + (pose[index].y - 0.34) * 0.025 / 0.065
      const smaller = pose.map(({ x, y, ...point }, index) => ({
        ...point,
        x: 0.5 + (x - 0.5) * scale,
        y: 0.5 + (y - 0.5) * scale + 0.00045 * Math.sin(frame * 2 + index),
      }))
      const step = tracker.update(smaller, frame * frameMs, 4 / 3).shoulderStep
      if (step && detected.at(-1) !== step) detected.push(step)
    }
    assert.deepEqual(detected, [1, -1], `pose scale ${scale}`)
  }
})

it('does not send a trail when the arms sway with the torso', () => {
  assert(replay('body-sway').every(({ trail }) => trail.speed === 0))
})

it('does not send a trail when only the head and shoulders are visible', () => {
  assert(replay('subtle-body-sway').every(({ trail }) => trail.speed === 0))
})

it('isolates wrist motion from a torso lean in both camera directions', () => {
  for (const mirrored of [false, true]) {
    const still = replay('lean-with-still-arms', 1, mirrored, { shoulderSteps: false })
    assert(still.every(({ trail, motion }) => !trail.speed && !motion.sweepVelocity && !motion.hipStep))
    const sweep = replay('sweep-during-lean', 1, mirrored, { shoulderSteps: false })
    assert.equal(sweep.find(({ trail }) => trail.speed > 0)?.trail.direction, mirrored ? -1 : 1)
  }
})

it('dims on a body dip with slight sideways drift without launching a trail', () => {
  const playback = replay('vertical-body-drift')
  const lowest = Math.min(...playback.map(({ dimmer }) => dimmer))
  assert(lowest < initialDimmer - 0.15)
  assert(playback.at(-1)!.dimmer > lowest + 0.15)
  assert(playback.every(({ trail }) => trail.speed === 0))
})

it('finishes a short rightward sweep without stalling or reversing near the middle', () => {
  const playback = replay('short-swipe')
  const start = playback.findIndex(({ trail }) => trail.visibility > 0.1)
  assert(start >= 0, 'The gesture should launch the trail')
  const positions = playback.slice(start).map(({ trail }) => trail.position)
  const finish = positions.findIndex(position => position >= 1)
  const visiblePass = finish < 0 ? positions : positions.slice(0, finish + 1)
  assert(visiblePass.every((position, index) => index === 0 || position > visiblePass[index - 1]),
    'The trail stopped or moved backwards before reaching the end')
  assert(finish >= 0, 'The trail never reached the far end')
})

it('slows the light within the same sweep while the hand is still moving', () => {
  const playback = replay('speed-changing-swipe')
  const fast = playback[12]
  const slowing = playback[18]
  assert((slowing.motion.sweepVelocity ?? 0) > 0.2)
  assert(slowing.trail.speed > 0 && slowing.trail.speed < fast.trail.speed * 0.65)
  assert(slowing.trail.position > fast.trail.position)
})

it('launches and completes mirrored swipes at the same time', () => {
  const right = replay('short-swipe')
  const left = replay('short-swipe-left')
  const rightLaunch = right.findIndex(({ trail }) => trail.speed > 0)
  const leftLaunch = left.findIndex(({ trail }) => trail.speed > 0)
  assert(rightLaunch >= 0)
  assert.equal(rightLaunch, leftLaunch)
  assert.equal(right[rightLaunch].trail.direction, 1)
  assert.equal(left[leftLaunch].trail.direction, -1)
  const rightEnd = right.findIndex(({ trail }) => trail.speed > 0 && trail.position >= 1)
  const leftEnd = left.findIndex(({ trail }) => trail.speed > 0 && trail.position <= 0)
  assert(rightEnd > rightLaunch)
  assert.equal(rightEnd, leftEnd)
})

it('reverses an active trail in place on an immediate deliberate counter-swipe', () => {
  const trails = replay('counter-swipe').map(({ trail }) => trail)
  const turn = trails.findIndex((trail, index) => index > 0 && trail.direction === -1 && trails[index - 1].speed > 0)
  assert(turn > 0, 'The original trail should reverse while still moving')
  const before = trails[turn - 1].position
  const after = trails[turn].position
  assert(before > 0 && before < 1)
  assert(after > 0 && after < before, 'The trail should turn from its current location')
})

it('dims immediately on a body dip, holds, and brightens when straightening up', () => {
  for (const mirrored of [false, true]) {
    const playback = replay('vertical-lift', 1, mirrored)
    const firstDip = playback.findIndex(({ motion }) => (motion.verticalDelta ?? 0) < 0)
    assert(firstDip > 0)
    assert(playback[firstDip].dimmer < initialDimmer)
    const lowered = playback[20].dimmer
    assert(lowered < initialDimmer - 0.15)
    assert.equal(playback[27].dimmer, lowered)
    assert(playback.at(-1)!.dimmer > lowered + 0.15)
    assert(Math.abs(playback.at(-1)!.dimmer - initialDimmer) < 0.005)
    assert(playback.every(({ trail, pair, motion }) => trail.speed === 0 && pair.visibility === 0 &&
      !motion.hipStep && !motion.raisedHand && !motion.wave))
  }
})

it('dims and brightens with the hips cropped out, without interfering with other gestures', () => {
  for (const mirrored of [false, true]) {
    const playback = replay('vertical-cropped', 1, mirrored, { shoulderSteps: false })
    const lowest = Math.min(...playback.map(({ dimmer }) => dimmer))
    assert(lowest < initialDimmer - 0.15)
    assert(playback.at(-1)!.dimmer > lowest + 0.15)
    assert(playback.every(({ trail, pair, hipLights }) => !trail.speed && !pair.visibility && !hipLights.pulses.length))
  }
})

it('ignores head movement and a single raised shoulder in a cropped shot', () => {
  const tracker = new MotionTracker({ shoulderSteps: false })
  for (let frame = 0; frame < 20; frame++) {
    const pose = gesturePose('vertical-cropped', 0)
    pose[0].y -= frame * 0.005
    pose[11].y -= frame * 0.005
    assert(!tracker.update(pose, frame * frameMs, 4 / 3).verticalDelta)
  }
})

it('does not jump in brightness when switching between the head and hips', () => {
  const tracker = new MotionTracker()
  tracker.update(gesturePose('vertical-lift', 500), 500)
  assert(!tracker.update(gesturePose('vertical-cropped', 550), 550).verticalDelta)
  assert((tracker.update(gesturePose('vertical-cropped', 600), 600).verticalDelta ?? 0) < 0)
  assert(!tracker.update(gesturePose('vertical-lift', 650), 650).verticalDelta)
})

it('keeps a diagonal arm gesture on the trail without adjusting brightness', () => {
  const playback = replay('diagonal-lift')
  assert(playback.some(({ trail }) => trail.speed > 0))
  assert(playback.every(({ motion, dimmer }) => !motion.verticalDelta && dimmer === initialDimmer))
})

it('keeps the dimmer fixed if a vertical gesture arrives during an active trail', () => {
  const playback = replay('vertical-during-trail')
  const lift = playback.filter(({ motion }) => (motion.verticalDelta ?? 0) < -0.01)
  assert(lift.length > 0)
  assert(lift.every(({ trail }) => trail.speed > 0))
  assert(lift.every(({ dimmer }) => dimmer === initialDimmer))
})

it('launches a rightward trail for a rising swipe across the body', () => {
  const playback = replay('cross-body-diagonal')
  const launch = playback.findIndex(({ trail }) => trail.speed > 0)
  assert(launch > 0)
  assert.equal(playback[launch].trail.direction, 1)
  assert(playback.slice(launch).some(({ trail }) => trail.position >= 1))
  const active = playback.slice(launch).filter(({ trail }) => trail.speed > 0)
  assert(active.every(({ dimmer }) => dimmer === playback[launch].dimmer))
})

it('launches a leftward trail for a descending swipe across the body', () => {
  const playback = replay('cross-body-down')
  const launch = playback.findIndex(({ trail }) => trail.speed > 0)
  assert(launch > 0)
  assert.equal(playback[launch].trail.direction, -1)
  assert(playback.slice(launch).some(({ trail }) => trail.speed > 0 && trail.position <= 0))
  const active = playback.slice(launch).filter(({ trail }) => trail.speed > 0)
  assert(active.every(({ dimmer }) => dimmer === playback[launch].dimmer))
})

it('keeps the dimmer and trail idle while a stationary skeleton jitters', () => {
  const playback = replay('stationary-jitter')
  assert(playback.every(({ dimmer, trail }) => dimmer === initialDimmer && trail.speed === 0))
  assert(playback.at(-1)!.idleFade.level < 0.1)
})
