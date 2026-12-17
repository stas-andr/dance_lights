import type { Point } from './motion.ts'

const clamp = (n: number, limit: number) => Math.max(-limit, Math.min(limit, n))

// Retarget camera coordinates in physical aspect ratio to the 640 × 480 demo rig.
// Both canvases are mirrored by CSS, so no left/right swap is needed here.
export class AvatarPose {
  private previous?: Point[]

  reset() { this.previous = undefined }

  update(points: Point[], aspect: number): Point[] {
    const seen = (i: number) => {
      const p = points[i]
      return p && (p.visibility ?? 1) >= 0.5 && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1
    }
    const shoulders = seen(11) && seen(12)
    const span = shoulders ? Math.abs(points[12].x - points[11].x) : 0
    const tracked = span > 0.045
    const midX = tracked ? (points[11].x + points[12].x) / 2 : 0.5
    const midY = tracked ? (points[11].y + points[12].y) / 2 : 0.4
    const hips = tracked && seen(23) && seen(24)
    const shift = hips ? clamp(((points[23].x + points[24].x) / 2 - midX) / span, 0.42) : 0
    const crouch = hips && seen(27) && seen(28)
      ? Math.max(0, clamp(2.25 - ((points[27].y + points[28].y) / 2 - midY) / (span * aspect), 0.5)) : 0
    const cx = 320 + clamp((midX - 0.5) * 240, 74)
    const cy = 181 + crouch * 96
    const rig = Array.from({ length: 33 }, () => ({ x: cx, y: cy }))
    rig[0] = { x: cx + (tracked && seen(0) ? clamp((points[0].x - midX) / span, 0.4) * 100 : 0), y: cy - 48 }
    for (const i of [11, 12]) {
      const side = (i === 11 ? -1 : 1) * (tracked && points[11].x > points[12].x ? -1 : 1)
      rig[i] = { x: cx + side * 50, y: cy + (tracked ? clamp((points[i].y - midY) / (span * aspect), 0.19) * 100 : 0) }
      rig[i + 12] = { x: cx + shift * 100 + side * 33, y: cy + 105 }
      rig[i + 14] = { x: cx + side * (45 + crouch * 25), y: 360 + crouch * 40 }
      rig[i + 16] = { x: cx + side * 51, y: 426 }
      for (const j of [i + 2, i + 4]) {
        const start = rig[j - 2]
        const visible = tracked && seen(i + 2) && seen(j)
        const dx = visible ? (points[j].x - points[j - 2].x) * aspect : side * (j === i + 2 ? 0.45 : 0.15)
        const dy = visible ? points[j].y - points[j - 2].y : 1
        const angle = Math.atan2(dx, dy)
        const length = j === i + 2 ? 68 : 74
        rig[j] = { x: start.x + Math.sin(angle) * length, y: start.y + Math.cos(angle) * length }
      }
    }
    if (rig[11].x > rig[12].x) {
      for (const i of [11, 13, 15, 23, 25, 27]) [rig[i], rig[i + 1]] = [rig[i + 1], rig[i]]
    }
    const last = this.previous
    const result = rig.map(({ x, y }, i) => {
      const a = last?.[i]
      if (!a || !tracked) return { x: x / 640, y: y / 480 }
      const gain = Math.hypot(x - a.x * 640, y - a.y * 480) > 9 ? 0.82 : 0.38
      return { x: a.x + (x / 640 - a.x) * gain, y: a.y + (y / 480 - a.y) * gain }
    })
    this.previous = tracked ? result : undefined
    return result
  }
}
