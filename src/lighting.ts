import type { HandSide, RaisedHands } from './motion.ts'

export type FirstLedSide = HandSide

export interface LightTrail {
  position: number
  direction: number
  visibility: number
  speed: number
  reverseDistance: number
  launchTravel?: number
  quietMs?: number
  rainbow?: boolean
}

export const idleTrail: LightTrail = { position: 0, direction: 1, visibility: 0, speed: 0, reverseDistance: 0 }
export const bulbCounts = [19, 25, 50, 100, 150]
export let ledCount = bulbCounts[0]

export function setLedCount(count: number) {
  if (!bulbCounts.includes(count)) return
  ledCount = count
  idleShoulderLights.center = (count - 1) / 2
}

export function treeLayout(count: number, width: number, height: number) {
  const top = Math.round(count * 3 / 19)
  const middle = Math.round(count * 6 / 19)
  return [
    { size: top, span: 0.26, y: 0.30 },
    { size: middle, span: 0.51, y: 0.49 },
    { size: count - top - middle, span: 0.73, y: 0.68 },
  ].flatMap(({ size, span, y }, row) => Array.from({ length: size }, (_, index) => {
    const progress = index / (size - 1)
    const across = row % 2 === 0 ? progress : 1 - progress
    return {
      start: index === 0,
      x: (0.48 + (across - 0.5) * span) * width,
      y: (y + 0.064 * Math.sin(progress * Math.PI)) * height,
    }
  }))
}

export function mapLedIndex(index: number, firstLedSide: FirstLedSide) {
  return firstLedSide === 'left' ? index : ledCount - 1 - index
}

export function bulbHue(index: number, trail: LightTrail, firstLedSide: FirstLedSide) {
  if (!trail.rainbow) return [38, 347, 158, 268, 197][index % 5]
  const coordinate = mapLedIndex(index, firstLedSide) / (ledCount - 1)
  const phase = (coordinate - trail.position) * trail.direction
  return ((42 + phase * 900) % 360 + 360) % 360
}

export function wireWaveOffset(position: number, trail: LightTrail) {
  if (!trail.rainbow || position === 0 || position === 1) return 0
  const distance = (position - trail.position) * trail.direction
  const envelope = Math.exp(-((distance + 0.11) ** 2) / (2 * 0.18 ** 2))
  const anchors = Math.sin(Math.PI * position)
  return Math.sin(distance * 2 * Math.PI / 0.48) * envelope * anchors * trail.visibility
}
interface HipPulse {
  direction: number
  position: number
  speed: number
}

export const idleHipLights = {
  pulses: [] as HipPulse[], heldDirection: 0, lastDirection: 0, sinceLaunch: Infinity, combo: 0, launched: 0,
}
export type HipLights = typeof idleHipLights

export function stepHipLights(state: HipLights, direction: number, elapsed: number, blocked: boolean): HipLights {
  if (blocked) return { ...idleHipLights, heldDirection: direction }
  const sinceLaunch = state.sinceLaunch + elapsed
  const pulses = state.pulses
    .map(pulse => ({ ...pulse, position: pulse.position + pulse.speed * pulse.direction * elapsed / 1000 }))
    .filter(({ position }) => position > -0.23 && position < 1.23)
  if (!direction || state.heldDirection === direction) {
    return { ...state, pulses, heldDirection: direction, sinceLaunch, launched: 0 }
  }
  const combo = direction === state.lastDirection && sinceLaunch <= 1600 ? Math.min(3, state.combo + 1) : 1
  pulses.push({ direction, position: 0.5, speed: [0.86, 1.02, 1.55][combo - 1] })
  return { pulses, heldDirection: direction, lastDirection: direction, sinceLaunch: 0, combo, launched: direction }
}

export function hipLightStrength(position: number, state: HipLights) {
  let strength = 0
  for (const pulse of state.pulses) {
    const distance = (position - pulse.position) * pulse.direction
    const width = distance > 0 ? 0.055 : 0.11
    const fade = Math.min(1, (pulse.direction > 0 ? 1.23 - pulse.position : pulse.position + 0.23) / 0.23)
    strength = Math.max(strength, Math.max(0, 1 - Math.abs(distance) / (width * 2)) * fade)
  }
  return strength
}

export const idleShoulderLights = { center: (ledCount - 1) / 2, visible: false, locked: false, quietMs: 0, radius: 1 }
export type ShoulderLights = typeof idleShoulderLights

export function stepShoulderLights(state: ShoulderLights, direction: number, elapsed: number, radius = 1): ShoulderLights {
  if (direction) {
    if (state.locked) return { ...state, visible: true, quietMs: 0 }
    const center = Math.max(radius, Math.min(ledCount - 1 - radius, state.center + Math.sign(direction)))
    return { center, visible: true, locked: true, quietMs: 0, radius }
  }
  if (!state.locked) return state
  const quietMs = state.quietMs + elapsed
  return { ...state, locked: quietMs < 150, quietMs }
}

export function shoulderLightLevel(index: number, state: ShoulderLights, level: number, firstLedSide: FirstLedSide, background: number, fade = 1) {
  const coordinate = mapLedIndex(index, firstLedSide)
  const emphasis = Math.min(1, level * fade)
  return Math.abs(coordinate - state.center) <= state.radius ? background + (1 - background) * emphasis : background
}
interface HandChannel {
  lit: boolean
  elapsed: number
}

interface HandLight {
  active?: RaisedHands
  left: HandChannel
  right: HandChannel
}

const idleHandChannel: HandChannel = { lit: false, elapsed: 0 }
export const idleHandLight: HandLight = { left: idleHandChannel, right: idleHandChannel }

function stepHandChannel(channel: HandChannel, raised: boolean, elapsed: number): HandChannel {
  if (raised === channel.lit) return { lit: channel.lit, elapsed: 0 }
  const held = channel.elapsed + elapsed
  return held >= (raised ? 75 : 85) ? { lit: raised, elapsed: 0 } : { ...channel, elapsed: held }
}

export function stepHandLight(state: HandLight, hands: RaisedHands | undefined, elapsed: number): HandLight {
  const left = stepHandChannel(state.left, hands === 'left' || hands === 'both', elapsed)
  const right = stepHandChannel(state.right, hands === 'right' || hands === 'both', elapsed)
  const active = left.lit && right.lit ? 'both' : left.lit ? 'left' : right.lit ? 'right' : undefined
  return { active, left, right }
}

export const idlePair = { direction: 0, position: 0, visibility: 0, speed: 0, travel: 0, latched: 0, quietMs: 0 }
export type PairTrail = typeof idlePair

function followSpeed(previous: number, requested: number, coast: number, elapsed: number) {
  if (requested > 0) return previous + (requested - previous) * (1 - Math.exp(-elapsed / 85))
  return previous + (Math.min(previous, coast) - previous) * (1 - Math.exp(-elapsed / 520))
}

function stepPairTrail(state: PairTrail, velocity: number, elapsed: number, clap: boolean): PairTrail {
  const sign = Math.sign(velocity)
  const quietMs = sign === 0 ? state.quietMs + elapsed : 0
  const latched = quietMs >= 140 ? 0 : state.latched
  const travel = sign <= 0 || sign === latched
    ? 0
    : (Math.sign(state.travel) === sign ? state.travel : 0) + velocity * elapsed / 1000
  if ((clap && latched !== -1) || travel >= 0.12) {
    const direction = clap ? -1 : 1
    return {
      direction, position: direction > 0 ? 0 : 0.5, visibility: 1,
      speed: Math.min(1.65, 0.48 + Math.abs(velocity) * 0.28), travel: 0, latched: direction, quietMs: 0,
    }
  }
  const requested = state.direction * velocity > 0.2 ? Math.min(1.65, 0.48 + Math.abs(velocity) * 0.28) : 0
  const speed = followSpeed(state.speed, requested, 0.72, elapsed)
  const position = Math.max(0, Math.min(0.5, state.position + state.direction * speed * elapsed / 1000))
  const atEnd = state.direction > 0 ? position >= 0.5 : position <= 0
  const visibility = atEnd ? state.visibility * Math.exp(-elapsed / 120) : state.visibility
  return { ...state, position, visibility, speed, travel, latched, quietMs }
}

export function stepHorizontalEffects(
  trail: LightTrail, pair: PairTrail, shoulderLights: ShoulderLights, velocity: number,
  pairVelocity: number, elapsed: number, clap = false, shoulderDirection = 0, wave = 0,
  wristVelocity = 0,
) {
  const wristSweep = Math.abs(wristVelocity) > 0.2
  const step = shoulderDirection
  const nextShoulder = stepShoulderLights(shoulderLights, step, elapsed)
  if (wave && (!trail.rainbow || trail.direction !== wave)) {
    return {
      trail: { ...idleTrail, direction: wave, position: wave > 0 ? 0 : 1, visibility: 1, speed: 1.45, rainbow: true },
      pair: idlePair, shoulderLights: { ...nextShoulder, visible: false },
    }
  }
  if (trail.rainbow && !clap && !pairVelocity && !step) {
    return { trail: stepLightTrail(trail, 0, elapsed), pair: idlePair, shoulderLights: nextShoulder }
  }
  if (step) return { trail: idleTrail, pair: idlePair, shoulderLights: nextShoulder }
  const nextPair = !clap && !pairVelocity && pair.visibility < 0.01 && !pair.latched && !pair.travel
    ? idlePair : stepPairTrail(pair, pairVelocity, elapsed, clap)
  const suppressSingle = Boolean(pairVelocity) || nextPair.visibility >= 0.01
  const sweepVelocity = wristSweep ? wristVelocity : nextShoulder.locked ? 0 : velocity
  const nextTrail = suppressSingle ? idleTrail : stepLightTrail(trail, sweepVelocity, elapsed)
  return {
    trail: nextTrail,
    pair: nextPair,
    shoulderLights: nextTrail.speed || nextPair.visibility >= 0.01 ? { ...nextShoulder, visible: false } : nextShoulder,
  }
}

export const initialDimmer = 0.24
export const initialRenderedBrightness = { dimmer: initialDimmer, left: 0, right: 0 }
export type RenderedBrightness = typeof initialRenderedBrightness

export function stepRenderedBrightness(state: RenderedBrightness, dimmer: number, hands: RaisedHands | undefined, elapsed: number) {
  const follow = (current: number, target: number) =>
    current + (target - current) * (1 - Math.exp(-elapsed / (target > current ? 55 : 135)))
  return {
    dimmer: state.dimmer + (dimmer - state.dimmer) * (1 - Math.exp(-elapsed / 85)),
    left: follow(state.left, hands === 'left' || hands === 'both' ? 1 : 0),
    right: follow(state.right, hands === 'right' || hands === 'both' ? 1 : 0),
  }
}
export const initialDimmerState = { level: initialDimmer }
export const initialIdleFade = { elapsed: 0, level: 1 }

export function stepIdleFade(state: typeof initialIdleFade, moving: boolean, elapsed: number) {
  const quietTime = moving ? 0 : state.elapsed + elapsed
  const target = quietTime >= 650 ? 0.06 : 1
  const blend = 1 - Math.exp(-elapsed / (target === 1 ? 100 : 420))
  return { elapsed: quietTime, level: state.level + (target - state.level) * blend }
}

export function dimmerBackground(state: RenderedBrightness, brightness: number) {
  const base = 0.02 + 0.76 * state.dimmer * brightness
  return base + (Math.min(base, 0.04) - base) * Math.max(state.left, state.right)
}

export function adjustDimmer(level: number, verticalDelta: number, trail: LightTrail) {
  if (trail.speed > 0) return level
  return Math.max(0, Math.min(1, level + verticalDelta * 0.7))
}

export function stepDimmerGesture(state: typeof initialDimmerState, verticalDelta: number, blocked: boolean) {
  if (blocked || !verticalDelta) return state
  return { level: adjustDimmer(state.level, verticalDelta, idleTrail) }
}

export function stepLightTrail(trail: LightTrail, velocity: number, elapsed: number): LightTrail {
  const active = trail.speed > 0
  if (trail.quietMs !== undefined) {
    const quietMs = Math.abs(velocity) <= 0.2 ? trail.quietMs + elapsed : 0
    const reverseDistance = trail.direction * velocity < -0.55
      ? trail.reverseDistance + Math.abs(velocity) * elapsed / 1000
      : 0
    // During rearming, only a deliberate sweep away from the finished end may launch.
    if (reverseDistance < 0.34) {
      return quietMs >= 125 ? idleTrail : { ...trail, quietMs, reverseDistance }
    }
  } else if (!active) {
    if (Math.abs(velocity) <= 0.2) return idleTrail
    const previous = trail.launchTravel ?? 0
    const launchTravel = (Math.sign(previous) === Math.sign(velocity) ? previous : 0) + velocity * elapsed / 1000
    if (Math.abs(launchTravel) < 0.075) return { ...idleTrail, launchTravel }
  }
  const opposite = active && trail.direction * velocity < -0.55
  const oppositeTravel = opposite ? trail.reverseDistance + Math.abs(velocity) * elapsed / 1000 : 0
  // Require a deliberate counter-sweep of roughly a third of a shoulder width.
  const reversing = oppositeTravel >= 0.34
  const direction = active && !reversing ? trail.direction : Math.sign(velocity)
  const requestedSpeed = direction * velocity > 0.2
    ? Math.min(3.2, 0.52 + (Math.abs(velocity) - 0.2) * 0.70)
    : 0
  const speed = trail.rainbow ? trail.speed
    : reversing || !active ? requestedSpeed
    : followSpeed(trail.speed, requestedSpeed, 0.9, elapsed)
  const start = active ? trail.position : direction > 0 ? 0 : 1
  const position = start + direction * speed * elapsed / 1000
  if (position > 1.65 || position < -0.65) {
    return { ...idleTrail, direction, quietMs: 0, reverseDistance: oppositeTravel }
  }
  const visibility = trail.visibility + (1 - trail.visibility) * (1 - Math.exp(-elapsed / 65))
  return { position, direction, visibility, speed, reverseDistance: reversing ? 0 : oppositeTravel, rainbow: trail.rainbow }
}

export function sideLightLevel(position: number, head: number, direction: number, level: number, firstLedSide: FirstLedSide, background = 0.06) {
  const coordinate = firstLedSide === 'left' ? position : 1 - position
  const distance = (coordinate - head) * direction
  const width = distance > 0 ? 0.095 : 0.21
  const gradient = Math.exp(-0.5 * (distance / width) ** 2)
  return background + (1 - background) * level * gradient
}

export function pairLightLevel(position: number, pair: PairTrail, level: number, background: number) {
  const distance = Math.abs(Math.abs(position - 0.5) - pair.position)
  return background + (1 - background) * level * pair.visibility * Math.exp(-0.5 * (distance / 0.095) ** 2)
}

export function handLightLevel(position: number, hands: Pick<RenderedBrightness, 'left' | 'right'>, level: number, firstLedSide: FirstLedSide, background: number) {
  const coordinate = firstLedSide === 'left' ? position : 1 - position
  const leftMix = Math.max(0, Math.min(1, (0.53 - coordinate) / 0.06))
  const strength = hands.left * leftMix + hands.right * (1 - leftMix)
  return background + (1 - background) * level * strength
}

// A soft travelling highlight with a smaller tail. Hue comes from the selected palette.
export function waitingLight(position: number, time: number, reduced: boolean) {
  if (reduced) return .42
  const phase = 2 * Math.PI * (position - time / 3600)
  const crest = (offset: number) => ((1 + Math.cos(phase + offset)) / 2) ** 16
  return .16 + .66 * crest(0) + .17 * crest(.85)
}
