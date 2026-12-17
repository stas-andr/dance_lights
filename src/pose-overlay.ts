import type { Point } from './motion.ts'

export const overlaySampleWidth = 96
export const overlaySampleHeight = 72
const patchRadius = 5

export function bodyOutlineVisibility(points: Point[]) {
  const visible = Array.from({ length: 33 }, (_, index) => {
    const point = points[index]
    return Boolean(point && (point.visibility ?? 1) >= 0.5)
  })
  for (const side of [0, 1]) {
    const wrist = 15 + side
    const knee = 25 + side
    const ankle = 27 + side
    visible[wrist] = visible[wrist] && visible[13 + side]
    for (const joint of [17, 19, 21]) visible[joint + side] &&= visible[wrist]
    visible[ankle] &&= visible[knee]
    for (const joint of [29, 31]) visible[joint + side] &&= visible[ankle]
  }
  return visible
}

interface OverlayPoint {
  point: Point
  pixels: Uint8Array
}

export class PoseOverlayStabilizer {
  private points: OverlayPoint[] = []

  reset() {
    this.points = []
  }

  update(points: Point[], rgba: Uint8ClampedArray) {
    this.points = points.map((point, index) => {
      const previous = this.points[index]
      if (!previous || (previous.point.visibility ?? 1) < 0.5) return { point, pixels: this.sample(rgba, point) }
      const hidden = (point.visibility ?? 1) < 0.5
      if (!hidden && Math.hypot(point.x - previous.point.x, point.y - previous.point.y) < 0.004) return previous

      // Read the same patch of video even if the model moves its landmark.
      const patch = this.sample(rgba, previous.point)
      let sum = 0
      let squared = 0
      for (let i = 0; i < patch.length; i++) {
        const difference = patch[i] - previous.pixels[i]
        sum += difference
        squared += difference * difference
      }
      // Subtract the common brightness change to ignore uniform exposure shifts.
      const variance = squared / patch.length - (sum / patch.length) ** 2
      return variance >= 25 ? { point, pixels: this.sample(rgba, point) } : previous
    })
    return this.points.map(({ point }) => point)
  }

  private sample(rgba: Uint8ClampedArray, point: Point) {
    const x = Math.max(patchRadius, Math.min(overlaySampleWidth - 1 - patchRadius, Math.round(point.x * overlaySampleWidth)))
    const y = Math.max(patchRadius, Math.min(overlaySampleHeight - 1 - patchRadius, Math.round(point.y * overlaySampleHeight)))
    const patch = new Uint8Array((2 * patchRadius + 1) ** 2)
    let index = 0
    for (let row = y - patchRadius; row <= y + patchRadius; row++) {
      for (let column = x - patchRadius; column <= x + patchRadius; column++) {
        const offset = (row * overlaySampleWidth + column) * 4
        patch[index++] = (rgba[offset] + rgba[offset + 1] * 2 + rgba[offset + 2]) / 4
      }
    }
    return patch
  }
}
