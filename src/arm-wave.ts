import type { Point } from './motion'

const leftToRight = [0, 1, 2, 3]
const rightToLeft = [3, 2, 1, 0]

export class ArmWaveDetector {
  private heights: (number | undefined)[] = []
  private rising = [false, false, false, false]
  private peaks = [-Infinity, -Infinity, -Infinity, -Infinity]
  private transferSide = 0
  private transferAt = -Infinity
  private lastWaveAt = -Infinity
  preparing = false

  reset() {
    this.heights = []
    this.rising.fill(false)
    this.peaks.fill(-Infinity)
    this.transferSide = 0
    this.transferAt = -Infinity
    this.lastWaveAt = -Infinity
    this.preparing = false
  }

  update(points: Point[], time: number, elapsed: number, shoulderWidth: number, shoulderY: number, aspect: number, sensitivity: number) {
    const [leftWrist, leftElbow, rightElbow, rightWrist] = [15, 13, 14, 16].map(index => points[index])
    const tracked = (point: Point | undefined): point is Point =>
      Boolean(point && (point.visibility ?? 1) >= 0.5 && point.x >= 0 && point.x <= 1)
    const armScale = shoulderWidth * aspect
    if (!tracked(leftElbow) || !tracked(rightElbow) ||
        Math.abs(leftElbow.x - rightElbow.x) < shoulderWidth * 1.35 ||
        [leftElbow, rightElbow].some(point => Math.abs(point.y - shoulderY) > armScale * 0.95)) {
      this.reset()
      return 0
    }

    // Sort by screen position since the preview mirrors the camera image.
    const arms = leftElbow.x > rightElbow.x
      ? [leftWrist, leftElbow, rightElbow, rightWrist]
      : [rightWrist, rightElbow, leftElbow, leftWrist]
    const firstWrist = tracked(arms[0])
    const lastWrist = tracked(arms[3])
    if ((!firstWrist && !lastWrist) ||
        (firstWrist && arms[0].x < arms[1].x - shoulderWidth * 0.15) ||
        (lastWrist && arms[3].x > arms[2].x + shoulderWidth * 0.15) ||
        [arms[0], arms[3]].some(point => tracked(point) && Math.abs(point.y - shoulderY) > armScale * 1.15)) {
      this.reset()
      return 0
    }
    const targets = arms.map(point => tracked(point) ? (point.y - shoulderY) / armScale : undefined)
    const previous = this.heights
    if (elapsed <= 0) {
      this.heights = targets
      return 0
    }
    const blend = 1 - Math.exp(-elapsed / 45)
    this.heights = targets.map((target, index) => {
      const last = previous[index]
      if (target === undefined || last === undefined) {
        this.rising[index] = false
        this.peaks[index] = -Infinity
        return target
      }
      const height = last + (target - last) * blend
      const rising = (last - height) * 1000 / elapsed > 0.75 / sensitivity
      if (rising && !this.rising[index]) this.peaks[index] = time
      this.rising[index] = rising
      return height
    })

    const available = (order: number[]) => order.filter(index => targets[index] !== undefined)
    const ordered = (order: number[]) => this.peaks[order[order.length - 1]] === time &&
      time - this.peaks[order[0]] >= 100 && time - this.peaks[order[0]] <= 1250 && order.slice(1).every((index, step) => {
      const gap = this.peaks[index] - this.peaks[order[step]]
      return gap >= 0 && gap <= 500
    })
    const forward = available(leftToRight)
    const backward = available(rightToLeft)
    const shoulderOnLeft = points[11].x > points[12].x ? points[11] : points[12]
    const shoulderOnRight = shoulderOnLeft === points[11] ? points[12] : points[11]
    const elbowGap = (this.heights[1] ?? 0) - (this.heights[2] ?? 0) -
      (shoulderOnLeft.y - shoulderOnRight.y) / armScale
    let transfer = 0
    // A rolling wave can lift the elbow and wrist together on each side.
    // Require both pairs to switch sides relative to their own shoulders.
    const wristGap = (this.heights[0] ?? 0) - (this.heights[3] ?? 0) -
      (shoulderOnLeft.y - shoulderOnRight.y) / armScale
    const shifted = firstWrist && lastWrist
      ? Math.abs(arms[0].x - arms[3].x) >= 2.9 * shoulderWidth &&
        Math.abs(elbowGap) >= .06 && wristGap * Math.sign(elbowGap) >= .2
      : Math.abs(elbowGap) >= .14
    if (shifted) {
      const side = Math.sign(elbowGap)
      const gap = time - this.transferAt
      if (this.transferSide && this.transferSide !== side && gap >= 80 && gap <= 950) transfer = side
      this.transferSide = side
      this.transferAt = time
    }
    const direction = time - this.lastWaveAt < 450 ? 0
      : ordered(forward) ? 1 : ordered(backward) ? -1 : transfer
    this.preparing = [forward, backward].some(([first, second]) => {
      const gap = this.peaks[second] - this.peaks[first]
      return gap >= 65 && gap <= 350 && time - this.peaks[second] <= 350
    })
    if (direction) {
      this.peaks.fill(-Infinity)
      this.lastWaveAt = time
    }
    return direction
  }
}
