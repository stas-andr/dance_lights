import type { Point } from './motion'

export function demoPose(time: number, horizontalSweep = false, sway = Math.sin(time / 500 * Math.PI) * 0.05): Point[] {
  const beat = time / 500 * Math.PI * 2
  const bounce = Math.cos(beat) * 0.055
  const points: Point[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }))
  const place = (index: number, x: number, y: number) => {
    points[index] = { x, y, visibility: 1 }
  }
  place(0, 0.5 + sway, 0.22 - bounce)
  for (const [index, side] of [[0, -1], [1, 1]]) {
    place(11 + index, 0.5 + side * 0.09 + sway, 0.34 - bounce)
    place(13 + index, 0.5 + side * 0.15 + sway, 0.43 + Math.sin(beat) * side * 0.08)
    place(15 + index, 0.5 + side * 0.23 + sway, 0.4 + Math.sin(beat) * side * 0.17)
    place(23 + index, 0.5 + side * 0.06 + sway, 0.57 - bounce)
    place(25 + index, 0.5 + side * 0.11 + sway / 2, 0.71 - bounce / 2)
    place(27 + index, 0.5 + side * 0.14, 0.87)
  }
  if (horizontalSweep) {
    place(15, 0.5 + sway + Math.sin(beat / 3) * 0.24, 0.43)
  }
  return points
}

// Start every demonstration with the shoulders, hips and feet on the same axis.
export function centeredDemoPose() {
  return demoPose(125, false, 0)
}
