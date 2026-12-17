import { defaultTravel, HandTravel } from './clap-profile.ts'
import { ArmWaveDetector } from './arm-wave.ts'

export type HandSide = 'left' | 'right'
export type RaisedHands = HandSide | 'both'
export interface Point {
  x: number
  y: number
  visibility?: number
}

export interface Motion {
  intensity: number
  bpm: number | null
  phase: number
  sweep?: number
  sweepVelocity?: number
  horizontalWristVelocity?: number
  pairVelocity?: number
  clap?: boolean
  raisedHand?: RaisedHands
  shoulderStep?: number
  hipStep?: number
  verticalDelta?: number
  wave?: number
  wavePreparing?: boolean
}

export const idle: Motion = { intensity: 0, bpm: null, phase: 0 }
const joints = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
const trackedPoints = [0, ...joints]
const wrists = [15, 16]

interface WristMotion {
  position: number
  height: number
  anchorX: number
  anchorY: number
  tracksHip: boolean
  center: number
  activity: number
  lastMoved: number
  velocity: number
  mostlyHorizontal: boolean
  screenOffset: number
  screenVelocity: number
}

interface SweepMotion {
  position?: number
  velocity: number
  pairVelocity?: number
  horizontalWristVelocity?: number
}

function visible(point: Point | undefined): point is Point {
  return Boolean(point && (point.visibility ?? 1) >= 0.5)
}

export class MotionTracker {
  private previousTime?: number
  private jointPositions: (Point | undefined)[] = []
  private intensity = 0
  private smoothY?: number
  private trend = 0
  private turningPoint = 0
  private lastBeat?: number
  private periods: number[] = []
  private wrists: (WristMotion | undefined)[] = []
  private previousDimmerPose?: { left: Point; right: Point; anchor: Point; usesHips: boolean }
  private previousHead?: Point
  private shoulderHeights?: { left: number; right: number }
  private neutralTilt?: number
  private liftedShoulder = 0
  private hipMotion?: {
    offset: number; width: number; centerX: number; direction: number; heldMs: number
  }
  private activeHipDirection = 0
  private lastHipStepAt = -Infinity
  private hipSpan?: { x: number; y: number; time: number }
  private readonly travel = new HandTravel()
  minimumTravel = defaultTravel
  private clapHeld = false
  private lastClosingAt = -Infinity
  private pairTravel = 0
  private readonly armWave = new ArmWaveDetector()
  private readonly shoulderStepsEnabled: boolean

  constructor(options: { shoulderSteps?: boolean } = {}) {
    this.shoulderStepsEnabled = options.shoulderSteps ?? true
  }

  private resetRhythm() {
    this.smoothY = undefined
    this.trend = 0
    this.lastBeat = undefined
    this.periods = []
  }

  reset() {
    this.previousTime = undefined
    this.jointPositions = []
    this.intensity = 0
    this.wrists = []
    this.previousDimmerPose = undefined
    this.previousHead = undefined
    this.shoulderHeights = undefined
    this.neutralTilt = undefined
    this.liftedShoulder = 0
    this.hipMotion = undefined
    this.activeHipDirection = 0
    this.lastHipStepAt = -Infinity
    this.hipSpan = undefined
    this.travel.reset()
    this.clapHeld = false
    this.lastClosingAt = -Infinity
    this.pairTravel = 0
    this.armWave.reset()
    this.resetRhythm()
  }

  update(points: Point[], time: number, aspect = 1, sensitivity = 1): Motion {
    const [leftShoulder, rightShoulder, leftHip, rightHip] = [11, 12, 23, 24].map(index => points[index])
    if (!joints.some(index => visible(points[index]))) {
      this.reset()
      return idle
    }

    const hips = visible(leftHip) && visible(rightHip)
      ? { x: (leftHip.x + rightHip.x) / 2, y: (leftHip.y + rightHip.y) / 2 }
      : undefined
    const hipY = hips?.y
    const shouldersVisible = visible(leftShoulder) && visible(rightShoulder)
    const torso = Math.max(0.04, shouldersVisible
      ? hips
        ? Math.hypot(
            ((leftShoulder.x + rightShoulder.x) / 2 - hips.x) * aspect,
            (leftShoulder.y + rightShoulder.y) / 2 - hips.y,
          )
        : Math.hypot((rightShoulder.x - leftShoulder.x) * aspect, rightShoulder.y - leftShoulder.y)
      : 0.2)
    const previousTime = this.previousTime
    const elapsed = previousTime === undefined ? 0 : time - previousTime
    if (previousTime !== undefined && elapsed <= 0) return this.read(previousTime)
    if (elapsed > 350) this.reset()
    const contact = this.travel.update(points, time, aspect)
    this.previousTime = time
    const { distance, count, headDistance } =
      this.updateJointPositions(points, torso, aspect)
    const vertical = this.updateDimmerMotion(leftShoulder, rightShoulder, hips, points[0], torso, elapsed, aspect, sensitivity)
    const width = shouldersVisible ? Math.max(0.055, Math.abs(rightShoulder.x - leftShoulder.x)) : 1
    const trackedHips = this.trackHips(leftHip, rightHip, time)
    let sweep = shouldersVisible ? this.updateSweep(points, trackedHips, time, elapsed, aspect, sensitivity) : undefined
    const shoulderStep = this.shoulderStepsEnabled
      ? this.updateShoulderStep(leftShoulder, rightShoulder, elapsed, aspect, sensitivity)
      : 0
    const hipStep = this.updateHipStep(leftShoulder, rightShoulder, trackedHips, elapsed, aspect, sensitivity)
    if (hipStep) this.lastHipStepAt = time
    if (sweep && !sweep.pairVelocity && time - this.lastHipStepAt < 500 && Math.abs(sweep.velocity) < 0.95) {
      sweep = undefined
    }
    if (!shouldersVisible) {
      this.wrists = []
      this.pairTravel = 0
    }
    if (previousTime === undefined || elapsed > 350) return idle
    const speed = Math.max(distance / Math.max(1, count), headDistance * 0.55) / torso / (elapsed / 1000)
    const activity = Math.min(1, Math.max(0, speed - 0.12) / 1.88)
    this.intensity += (activity - this.intensity) * (1 - Math.exp(-elapsed / 135))
    const [leftWrist, rightWrist] = [points[15], points[16]]
    const leftRaised = shouldersVisible && visible(leftWrist) && leftWrist.y < leftShoulder.y - torso * 0.11
    const rightRaised = shouldersVisible && visible(rightWrist) && rightWrist.y < rightShoulder.y - torso * 0.11
    const raisedHand = leftRaised && rightRaised ? 'both' : leftRaised ? 'left' : rightRaised ? 'right' : undefined
    const clap = this.confirmClap(time, !raisedHand && contact ? contact.gap : Infinity,
      sweep?.pairVelocity ?? 0, contact?.closing ?? 0)
    const wave = shouldersVisible
      ? this.armWave.update(points, time, elapsed, width, (leftShoulder.y + rightShoulder.y) / 2, aspect, sensitivity)
      : 0
    if (!shouldersVisible) this.armWave.reset()

    if (hipY === undefined) {
      this.resetRhythm()
      return this.read(time, sweep, vertical, raisedHand, clap, shoulderStep, hipStep, wave)
    }
    if (this.smoothY === undefined) this.turningPoint = hipY
    const y = this.smoothY ?? hipY
    const next = y + (hipY - y) * (1 - Math.exp(-elapsed / 55))
    this.smoothY = next
    const threshold = torso * 0.045
    if (this.trend <= 0) {
      this.turningPoint = Math.min(this.turningPoint, next)
      if (next - this.turningPoint > threshold) {
        const period = this.lastBeat === undefined ? 0 : time - this.lastBeat
        if (period >= 300 && period <= 1200) {
          this.periods = [...this.periods.slice(-2), period]
        } else if (period > 1200) {
          this.periods = []
        }
        if (!period || period >= 300) this.lastBeat = time
        this.trend = 1
        this.turningPoint = next
      }
    } else {
      this.turningPoint = Math.max(this.turningPoint, next)
      if (this.turningPoint - next > threshold) {
        this.trend = -1
        this.turningPoint = next
      }
    }
    return this.read(time, sweep, vertical, raisedHand, clap, shoulderStep, hipStep, wave)
  }

  private trackHips(first: Point | undefined, second: Point | undefined, time: number): [Point, Point] | undefined {
    if (visible(first) && visible(second)) {
      this.hipSpan = { x: second.x - first.x, y: second.y - first.y, time }
      return [first, second]
    }
    const span = this.hipSpan
    if (!span || time - span.time > 1200) return undefined
    if (visible(first)) return [first, { x: first.x + span.x, y: first.y + span.y }]
    if (visible(second)) return [{ x: second.x - span.x, y: second.y - span.y }, second]
    return undefined
  }

  private updateHipStep(first: Point, second: Point, hips: [Point, Point] | undefined,
    elapsed: number, aspect: number, sensitivity: number) {
    if (!visible(first) || !visible(second) || !hips) {
      this.hipMotion = undefined
      this.activeHipDirection = 0
        return 0
    }
    const axisX = (second.x - first.x) * aspect
    const axisY = second.y - first.y
    const shoulderWidth = Math.hypot(axisX, axisY)
    const hipWidth = Math.hypot((hips[1].x - hips[0].x) * aspect, hips[1].y - hips[0].y)
    if (Math.abs(axisX) < 0.018 || hipWidth < 0.012) {
      this.hipMotion = undefined
      this.activeHipDirection = 0
        return 0
    }
    const centerX = (hips[0].x + hips[1].x) / 2
    const dx = (centerX - (first.x + second.x) / 2) * aspect
    const dy = (hips[0].y + hips[1].y - first.y - second.y) / 2
    // Project along the shoulder line; its perpendicular is the body's vertical axis.
    const screenSign = -Math.sign(axisX)
    const offset = screenSign * (dx * axisX + dy * axisY) / shoulderWidth
    const state = this.hipMotion ??= {
      offset, width: hipWidth, centerX, direction: 0, heldMs: 0,
    }
    const blend = 1 - Math.exp(-elapsed / 65)
    const previousOffset = state.offset
    const previousCenter = state.centerX
    state.offset += (offset - state.offset) * blend
    state.centerX += (centerX - state.centerX) * blend
    const shift = state.offset / state.width
    const threshold = 0.16 / sensitivity
    if (elapsed <= 0) return 0
    const speed = (state.offset - previousOffset) * 1000 / (state.width * elapsed)
    const hipSpeed = (previousCenter - state.centerX) * aspect * 1000 / (state.width * elapsed)
    const rearm = threshold * 0.45
    if (this.activeHipDirection && shift * this.activeHipDirection < rearm) this.activeHipDirection = 0
    if (this.activeHipDirection) return this.activeHipDirection
    const direction = Math.sign(shift)
    const continuing = state.direction === direction && state.heldMs > 0
    if (Math.abs(shift) >= threshold * 0.5 && speed * direction >= (continuing ? 0 : 0.0375 / sensitivity) &&
        hipSpeed * direction >= 0.0825 / sensitivity) {
      state.heldMs = (state.direction === direction ? state.heldMs : 0) + elapsed
      state.direction = direction
      if (state.heldMs >= 65 && Math.abs(shift) >= threshold) this.activeHipDirection = direction
    } else {
      state.heldMs = 0
      if (Math.abs(shift) < rearm && Math.abs(speed) < 0.12 / sensitivity) {
        const drift = 1 - Math.exp(-elapsed / 1100)
        state.width += (hipWidth - state.width) * drift
      }
    }
    return this.activeHipDirection
  }

  private updateShoulderStep(left: Point | undefined, right: Point | undefined, elapsed: number, aspect: number, sensitivity: number) {
    const span = visible(left) && visible(right)
      ? Math.hypot((right.x - left.x) * aspect, right.y - left.y)
      : 0
    if (!visible(left) || !visible(right) || span < 0.018) {
      this.shoulderHeights = undefined
      this.neutralTilt = undefined
      this.liftedShoulder = 0
      return 0
    }
    const previous = this.shoulderHeights ?? { left: left.y, right: right.y }
    const blend = 1 - Math.exp(-elapsed / 65)
    const heights = {
      left: previous.left + (left.y - previous.left) * blend,
      right: previous.right + (right.y - previous.right) * blend,
    }
    this.shoulderHeights = heights
    // Scale the shoulder tilt independently of the hips and the general torso-size floor.
    const tilt = (heights.left - heights.right) / span
    this.neutralTilt ??= tilt
    const delta = tilt - this.neutralTilt
    const threshold = Math.max(0.065 / sensitivity, 0.0013 / span)
    if (this.liftedShoulder && delta * this.liftedShoulder <= threshold * 0.45) this.liftedShoulder = 0
    if (this.liftedShoulder || elapsed <= 0) return this.liftedShoulder
    if (Math.abs(delta) < threshold * 0.45) {
      this.neutralTilt += (tilt - this.neutralTilt) * (1 - Math.exp(-elapsed / 1000))
      return 0
    }
    const direction = Math.sign(delta)
    const rising = direction > 0 ? previous.right - heights.right : previous.left - heights.left
    if (Math.abs(delta) >= threshold && rising / span * 1000 / elapsed > 0.18 / sensitivity) {
      this.liftedShoulder = direction
    }
    return this.liftedShoulder
  }

  private confirmClap(time: number, handsApart: number, pairVelocity: number, closing: number) {
    if (!Number.isFinite(handsApart)) {
      this.lastClosingAt = -Infinity
      return false
    }
    if (handsApart >= 0.7) this.clapHeld = false
    if (this.clapHeld) return false
    if (pairVelocity < 0) this.lastClosingAt = time
    if (closing < this.minimumTravel || handsApart > 0.5 || time - this.lastClosingAt > 160) return false
    this.lastClosingAt = -Infinity
    this.clapHeld = true
    return true
  }

  private updateDimmerMotion(left: Point | undefined, right: Point | undefined, hips: Point | undefined,
    nose: Point | undefined, torso: number, elapsed: number, aspect: number, sensitivity: number) {
    const previous = this.previousDimmerPose
    const anchor = hips ?? (visible(nose) ? nose : undefined)
    const usesHips = Boolean(hips)
    const current = visible(left) && visible(right) && anchor ? { left, right, anchor, usesHips } : undefined
    this.previousDimmerPose = current
    if (!previous || !current || previous.usesHips !== usesHips || elapsed <= 0) return 0

    const leftY = previous.left.y - current.left.y
    const rightY = previous.right.y - current.right.y
    const anchorY = previous.anchor.y - current.anchor.y
    const shoulderY = (leftY + rightY) / 2
    if (shoulderY * anchorY <= 0 || (!usesHips && (leftY * anchorY <= 0 || rightY * anchorY <= 0))) return 0

    // In a cropped shot, both shoulders must corroborate the head's movement.
    const shoulderTravel = usesHips ? Math.abs(shoulderY) : Math.min(Math.abs(leftY), Math.abs(rightY))
    const vertical = Math.min(shoulderTravel, Math.abs(anchorY))
    const sideways = Math.max(Math.abs(current.left.x + current.right.x - previous.left.x - previous.right.x) / 2,
      Math.abs(current.anchor.x - previous.anchor.x)) * aspect
    const minimumSpeed = usesHips ? 0.24 : 0.27
    const minimum = torso * elapsed / 1000 * minimumSpeed / Math.min(1.3, sensitivity)
    if (vertical < Math.max(minimum, sideways * 1.3)) return 0
    return Math.sign(anchorY) * vertical / torso
  }

  private updateJointPositions(points: Point[], torso: number, aspect: number) {
    const nose = points[0]
    const previousHead = this.previousHead
    this.previousHead = visible(nose) ? nose : undefined
    const head = this.previousHead && previousHead ? {
      x: (nose.x + previousHead.x) / 2,
      y: (nose.y + previousHead.y) / 2,
    } : undefined
    let distance = 0
    let count = 0
    let headDistance = 0
    for (const index of trackedPoints) {
      const current = index === 0 ? head : points[index]
      const anchor = this.jointPositions[index]
      if (!visible(current)) {
        this.jointPositions[index] = undefined
        continue
      }
      if (!anchor) {
        this.jointPositions[index] = current
        continue
      }
      if (index !== 0) count++
      const dx = current.x - anchor.x
      const dy = current.y - anchor.y
      const displacement = Math.hypot(dx * aspect, dy)
      const deadZone = torso * (index === 15 || index === 16 ? 0.045 : 0.06)
      if (displacement <= deadZone) continue

      const movement = displacement - deadZone
      this.jointPositions[index] = {
        x: anchor.x + dx * movement / displacement,
        y: anchor.y + dy * movement / displacement,
      }
      if (index === 0) headDistance = movement
      else distance += movement
    }
    return { distance, count, headDistance }
  }

  private updateSweep(points: Point[], hips: [Point, Point] | undefined, time: number, elapsed: number,
    aspect: number, sensitivity: number): SweepMotion | undefined {
    const [first, second] = [points[11], points[12]]
    const shoulderX = second.x - first.x
    const shoulderY = (second.y - first.y) / aspect
    const widthSquared = shoulderX ** 2 + shoulderY ** 2
    const shoulderWidth = Math.max(0.055, Math.sqrt(widthSquared))
    const lateralHipShift = hips && widthSquared > 0.0003
      ? ((hips[0].x + hips[1].x - first.x - second.x) * shoulderX +
        (hips[0].y + hips[1].y - first.y - second.y) * shoulderY / aspect) / (2 * widthSquared)
      : 0
    let dominant: WristMotion | undefined
    for (const [index, joint] of wrists.entries()) {
      const wrist = points[joint]
      if (!visible(wrist)) {
        this.wrists[index] = undefined
        continue
      }
      const shoulder = points[11 + index]
      const hip = hips?.[index]
      const tracksHip = visible(hip) && (hip.y - shoulder.y) / aspect > 0.02
      // Remove the pelvis' shared sideways shift so it cannot move both wrist references.
      const axisX = tracksHip ? hip.x - shoulder.x - lateralHipShift * shoulderX : 0
      const axisY = tracksHip ? (hip.y - shoulder.y) / aspect - lateralHipShift * shoulderY : 1
      const span = Math.hypot(axisX, axisY) * shoulderWidth
      const dx = wrist.x - shoulder.x
      const dy = (wrist.y - shoulder.y) / aspect
      // Measure lateral and vertical movement in the torso frame. Screen right is mirrored.
      const position = (dy * axisX - dx * axisY) / span
      const height = (dx * axisX + dy * axisY) / span
      const previous = this.wrists[index]
      const state = previous?.tracksHip === tracksHip ? previous : {
        position, height, anchorX: position, anchorY: height, tracksHip,
        center: position, activity: 0, lastMoved: -Infinity, velocity: 0, mostlyHorizontal: false,
        screenOffset: -dx, screenVelocity: 0,
      }
      this.wrists[index] = state
      const offsetX = position - state.anchorX
      const offsetY = height - state.anchorY
      const offset = Math.hypot(offsetX, offsetY)
      const noise = 0.06
      if (offset > noise) {
        const fraction = 1 - noise / offset
        state.anchorX += offsetX * fraction
        state.anchorY += offsetY * fraction
      }
      const alpha = 1 - Math.exp(-elapsed / 55)
      if (elapsed > 0) {
        const screenVelocity = (-dx - state.screenOffset) * 1000 / (shoulderWidth * elapsed)
        state.screenVelocity += (screenVelocity - state.screenVelocity) * alpha
        state.screenOffset = -dx
      }
      const smoothed = state.position + (state.anchorX - state.position) * alpha
      const displacement = smoothed - state.position
      const vertical = (state.anchorY - state.height) * alpha
      state.height += vertical
      const horizontal = Math.abs(displacement) >= Math.abs(vertical) * 0.35
      state.mostlyHorizontal = Math.abs(displacement) >= Math.abs(vertical)
      const delta = horizontal ? Math.abs(displacement) : 0
      if (elapsed > 0) state.velocity = horizontal ? displacement * 1000 / elapsed : 0
      state.position = smoothed
      state.activity = state.activity * Math.exp(-elapsed / 550) + Math.max(0, delta - elapsed * 0.00025)
      if (state.activity > 0.19 / sensitivity) state.lastMoved = time
      const active = time - state.lastMoved < 650
      state.center += (smoothed - state.center) * (1 - Math.exp(-elapsed / (active ? 1300 : 550)))
      // Ignore lateral motion inferred only from the changing torso reference.
      const wristMoved = state.screenVelocity * Math.sign(state.velocity) > 0.12 / sensitivity
      if (active && wristMoved && (!dominant || state.lastMoved > dominant.lastMoved || (
        state.lastMoved === dominant.lastMoved && state.activity > dominant.activity
      ))) dominant = state
    }
    const [a, b] = this.wrists
    if (a && b) {
      const [left, right] = points[15].x > points[16].x ? [a, b] : [b, a]
      const slower = Math.min(Math.abs(left.velocity), Math.abs(right.velocity))
      const faster = Math.max(Math.abs(left.velocity), Math.abs(right.velocity))
      if (left.mostlyHorizontal && right.mostlyHorizontal &&
          left.screenVelocity * left.velocity > 0 && right.screenVelocity * right.velocity > 0 &&
          right.velocity * left.velocity < 0 && slower > 0.35 / sensitivity && slower >= faster * 0.3 &&
          Math.abs(left.height - right.height) < 0.55) {
        const direction = Math.sign(right.velocity - left.velocity)
        const previous = Math.sign(this.pairTravel) === direction ? this.pairTravel : 0
        this.pairTravel = previous + direction * slower * elapsed / 1000
        if (Math.abs(this.pairTravel) >= 0.16 / sensitivity) return { velocity: 0, pairVelocity: direction * slower }
      } else {
        this.pairTravel = 0
      }
    } else {
      this.pairTravel = 0
    }
    if (!dominant) return undefined
    return {
      position: Math.max(-1, Math.min(1, (dominant.position - dominant.center) / 0.65)),
      velocity: dominant.velocity,
      horizontalWristVelocity: dominant.mostlyHorizontal ? dominant.velocity : undefined,
    }
  }

  private read(time: number, sweep?: SweepMotion, verticalDelta = 0, raisedHand?: RaisedHands, clap = false, shoulderStep = 0, hipStep = 0, wave = 0): Motion {
    const period = this.periods.reduce((sum, sample) => sum + sample, 0) / this.periods.length
    const sinceBeat = this.lastBeat === undefined ? Infinity : time - this.lastBeat
    const steady = this.periods.length >= 2 && this.periods.every(sample => Math.abs(sample - period) < period * 0.25)
    const hasTempo = steady && sinceBeat < period * 1.6 && this.intensity > 0.025
    const motion: Motion = {
      intensity: this.intensity,
      bpm: hasTempo ? 60_000 / period : null,
      phase: hasTempo ? (sinceBeat / period) % 1 : 0,
    }
    if (sweep) {
      if (sweep.position !== undefined) motion.sweep = sweep.position
      motion.sweepVelocity = sweep.velocity
      if (sweep.horizontalWristVelocity) motion.horizontalWristVelocity = sweep.horizontalWristVelocity
      if (sweep.pairVelocity !== undefined) motion.pairVelocity = sweep.pairVelocity
    }
    if (verticalDelta) motion.verticalDelta = verticalDelta
    if (raisedHand) motion.raisedHand = raisedHand
    if (clap) motion.clap = true
    if (shoulderStep) motion.shoulderStep = shoulderStep
    if (hipStep) motion.hipStep = hipStep
    if (wave) motion.wave = wave
    if (this.armWave.preparing) motion.wavePreparing = true
    return motion
  }
}
