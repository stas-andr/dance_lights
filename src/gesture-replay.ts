import { frameCount, frameMs, gesturePose, sequenceDuration, type Gesture } from './gestures.ts'
import { idleHipLights, stepHipLights, idleHandLight, idleShoulderLights, idlePair, idleTrail, initialDimmerState, initialIdleFade,
  initialRenderedBrightness, stepDimmerGesture, stepHandLight, stepHorizontalEffects, stepIdleFade, stepRenderedBrightness } from './lighting.ts'
import { MotionTracker } from './motion.ts'

export function replayGesture(gesture: Gesture, sensitivity = 1, mirrored = false, options: ConstructorParameters<typeof MotionTracker>[0] = {}) {
  const tracker = new MotionTracker(options)
  let horizontal = { trail: idleTrail, pair: idlePair, shoulderLights: idleShoulderLights }
  let hipLights = idleHipLights
  let dimmer = initialDimmerState
  let idleFade = initialIdleFade
  let handLight = idleHandLight
  let renderedBrightness = initialRenderedBrightness
  const length = gesture === 'all-gestures' ? sequenceDuration / frameMs : frameCount
  return Array.from({ length }, (_, index) => {
    const time = index * frameMs
    const pose = gesturePose(gesture, time, mirrored)
    const motion = tracker.update(pose, time, 4 / 3, sensitivity)
    handLight = stepHandLight(handLight, motion.raisedHand, frameMs)
    const acceptsGestures = !motion.raisedHand && !handLight.active
    const velocity = (acceptsGestures ? motion.sweepVelocity : motion.horizontalWristVelocity) ?? 0
    horizontal = handLight.active && Math.abs(velocity) <= 0.2 && !horizontal.trail.speed && !motion.wave
      ? { trail: idleTrail, pair: idlePair, shoulderLights: { ...horizontal.shoulderLights, visible: false } }
      : stepHorizontalEffects(horizontal.trail, horizontal.pair, horizontal.shoulderLights, velocity,
        acceptsGestures ? motion.pairVelocity ?? 0 : 0, frameMs,
        acceptsGestures && Boolean(motion.clap), acceptsGestures ? motion.shoulderStep : 0,
        motion.wave, motion.horizontalWristVelocity)
    const { trail, pair, shoulderLights } = horizontal
    const paired = Boolean(acceptsGestures && motion.pairVelocity) || pair.visibility >= 0.01
    hipLights = stepHipLights(hipLights, motion.hipStep ?? 0, frameMs,
      !acceptsGestures || paired || Boolean(trail.speed || motion.wavePreparing) ||
      Math.abs(motion.horizontalWristVelocity ?? 0) > 0.2)
    dimmer = stepDimmerGesture(dimmer, motion.verticalDelta ?? 0, !acceptsGestures ||
      paired || trail.speed > 0 || Math.abs(velocity) > 0.2 || Boolean(motion.shoulderStep || hipLights.pulses.length || motion.wavePreparing))
    const moving = motion.intensity > 0.035 || Boolean(motion.verticalDelta) ||
      Math.abs(motion.sweepVelocity ?? 0) > 0.2 || trail.speed > 0 || paired || Boolean(handLight.active || motion.shoulderStep || hipLights.pulses.length)
    idleFade = stepIdleFade(idleFade, moving, frameMs)
    renderedBrightness = stepRenderedBrightness(renderedBrightness, dimmer.level, trail.speed ? undefined : handLight.active, frameMs)
    return { pose, motion, trail, pair, dimmer: dimmer.level, idleFade, handLight, shoulderLights, hipLights, renderedBrightness }
  })
}
