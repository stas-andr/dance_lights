import type { Gesture } from './gestures.ts'
import type { LightTrail, PairTrail, HipLights } from './lighting.ts'
import type { HandSide, Motion, RaisedHands } from './motion.ts'

interface PracticeFrame {
  motion: Motion
  trail: LightTrail
  pair: PairTrail
  hipLights: HipLights
  hands: RaisedHands | undefined
  brightness: number
}

export class GesturePractice {
  static readonly target = 2
  private directions = new Set<number>()
  private firstPart = false
  private dimmerDirection = 0
  private dimmerExtreme: number
  private previousSweep = 0
  private previousWave = 0
  private previousHip = 0
  private readonly gesture: Gesture
  private baseline: number
  repetitions = 0

  get complete() {
    return this.repetitions >= GesturePractice.target
  }

  constructor(gesture: Gesture, brightness: number) {
    this.gesture = gesture
    this.baseline = brightness
    this.dimmerExtreme = brightness
  }

  pause(brightness: number) {
    this.firstPart = false
    this.directions.clear()
    this.previousSweep = this.previousWave = this.previousHip = this.dimmerDirection = 0
    this.baseline = this.dimmerExtreme = brightness
  }

  advance({ motion, trail, pair, hipLights, hands, brightness }: PracticeFrame) {
    if (this.complete) return
    let repetition = false
    switch (this.gesture) {
      case 'clap-and-spread':
        if (motion.clap && pair.direction === -1 && pair.visibility > 0) this.firstPart = true
        repetition = this.firstPart && pair.direction === 1 && pair.visibility >= 0.1
        break
      case 'across-chest-sweep':
        const sweep = trail.speed && !trail.rainbow ? trail.direction : 0
        if (sweep && sweep !== this.previousSweep) this.directions.add(sweep)
        this.previousSweep = sweep
        repetition = this.directions.size === 2
        break
      case 'vertical-lift':
        if (!this.dimmerDirection && Math.abs(brightness - this.baseline) >= 0.12) {
          this.dimmerDirection = Math.sign(brightness - this.baseline)
          this.dimmerExtreme = brightness
        }
        if (this.dimmerDirection * (brightness - this.dimmerExtreme) > 0) this.dimmerExtreme = brightness
        repetition = this.dimmerDirection * (this.dimmerExtreme - brightness) >= 0.12
        break
      case 'raise-both-in-order':
        if (hands === 'both') this.firstPart = true
        repetition = this.firstPart && !hands
        break
      case 'hip-weight-shift':
        const hip = hipLights.launched
        if (hip && hip !== this.previousHip) this.directions.add(hip)
        this.previousHip = hip
        repetition = this.directions.size === 2
        break
      case 'arm-wave':
        const wave = trail.rainbow ? motion.wave ?? 0 : 0
        repetition = Boolean(wave && wave !== this.previousWave)
        this.previousWave = wave
        break
    }
    if (repetition) {
      this.repetitions++
      this.firstPart = false
      this.directions.clear()
      this.dimmerDirection = 0
      this.baseline = brightness
      this.dimmerExtreme = brightness
    }
  }

  hipSideDone(side: HandSide) {
    return this.directions.has(side === 'left' ? -1 : 1)
  }
}
