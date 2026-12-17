import { replayGesture } from '../src/gesture-replay.ts'
import { hipLightStrength, bulbHue, dimmerBackground, handLightLevel, shoulderLightLevel, ledCount, pairLightLevel, sideLightLevel, wireWaveOffset } from '../src/lighting.ts'
import { frameMs, gestures, gestureSequence } from '../src/gestures.ts'

const scenarios = gestures.map(gesture => ({ gesture, name: gesture, sensitivity: 1 }))
scenarios.push({ gesture: 'hip-with-passive-hands', name: 'hip-with-passive-hands-160', sensitivity: 1.6 })
scenarios.push({ gesture: 'all-gestures', name: 'all-gestures-160', sensitivity: 1.6 })
let end = 0
const sequence = gestureSequence.map(({ duration, label }) => ({ end: end += duration, label }))
const recordings = Object.fromEntries(scenarios.flatMap(({ gesture, name, sensitivity }) => [false, true].map(mirrored => {
  const hipDemo = gesture.startsWith('hip-') || gesture.startsWith('hips-')
  const frames = replayGesture(gesture, sensitivity, mirrored, { shoulderSteps: !hipDemo && gesture !== 'all-gestures' }).map(({ pose, motion, trail, pair, renderedBrightness, idleFade, handLight, shoulderLights, hipLights }, index) => {
    const background = dimmerBackground(renderedBrightness, 1) * idleFade.level
    const hipGlow = Array.from({ length: ledCount }, (_, led) => hipLightStrength(led / (ledCount - 1), hipLights))
    const lamps = Array.from({ length: ledCount }, (_, led) => {
      const x = led / (ledCount - 1)
      const effect = pair.visibility >= 0.01 ? pairLightLevel(x, pair, idleFade.level, background)
        : shoulderLights.visible ? shoulderLightLevel(led, shoulderLights, 1, 'left', background, idleFade.level)
        : sideLightLevel(x, trail.position, trail.direction, trail.visibility * idleFade.level, 'left', background)
      return Math.max(effect, background + hipGlow[led] * (1 - background), handLightLevel(x, renderedBrightness, idleFade.level, 'left', background))
    })
    const hues = trail.rainbow || hipLights.pulses.length ? hipGlow.map((strength, led) =>
      strength > 0.06 ? 32 + 38 * strength : bulbHue(led, trail, 'left')) : undefined
    const wave = trail.rainbow ? Array.from({ length: 73 }, (_, point) => wireWaveOffset(point / 72, trail)) : undefined
    const phase = gesture === 'all-gestures' ? sequence.find(segment => index * frameMs < segment.end)?.label : undefined
    return { pose, lamps, hues, wave, phase, hipCombo: hipLights.pulses.length ? hipLights.combo : undefined, hipStep: motion.hipStep, dimmer: renderedBrightness.dimmer, litHalf: handLight.active, shoulderCenter: shoulderLights.visible ? shoulderLights.center + 1 : undefined,
      ledsPerSecond: trail.speed * (ledCount - 1),
      trailActive: trail.speed > 0 || pair.visibility >= 0.01 }
  })
  return [mirrored ? `${name}-mirrored` : name, frames]
})))
process.stdout.write(JSON.stringify({ frameMs, recordings }))
