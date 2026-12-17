import type { Point } from './motion.ts'

export const defaultTravel = .13

// Minimum travel of the two wrists in opposite directions, in shoulder widths.
export class HandTravel {
  private history: { time: number, a: number, b: number }[] = []
  reset() { this.history = [] }

  update(points: Point[], time: number, aspect: number) {
    const [l, r, a, b] = [11, 12, 15, 16].map(i => points[i])
    if (![l,r,a,b].every(p => p && (p.visibility ?? 1) >= .5 && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)) {
      this.reset()
      return
    }
    const width = Math.max(.055, Math.abs(l.x - r.x))
    this.history = this.history.filter(p => time - p.time <= 400)
    let closing = 0, left = 0, right = 0
    for (const p of this.history) {
      const sign = Math.sign(p.b - p.a)
      const da = (a.x - p.a) / width, db = (b.x - p.b) / width
      closing = Math.max(closing, Math.min(sign * da, -sign * db))
      left = Math.max(left, Math.abs(da))
      right = Math.max(right, Math.abs(db))
    }
    this.history.push({time, a: a.x, b: b.x})
    const gap = Math.hypot(a.x - b.x, (a.y - b.y) / aspect) / width
    return { closing, left, right, gap }
  }
}

export function fitTravel(sweeps: number[], claps: number[]) {
  if (sweeps.length < 3 || claps.length < 3) return
  const noise = Math.max(...sweeps)
  const signal = Math.min(...claps)
  if (signal < noise + .08 || signal < .16 || noise > .5) return
  return Math.min(.55, noise + .35 * (signal - noise))
}
