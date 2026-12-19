import type { Point } from './motion.ts'

type Joint = Pick<Point, 'x' | 'y'>
function mix(a: Joint, b: Joint, t: number) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}

// Use camera coordinates for contact, before retargeting changes the wrist separation.
export function clapContact(points: Point[], aspect: number) {
  const [a, b, l, r] = [11, 12, 15, 16].map(i => points[i])
  if (![a,b,l,r].every(p => p && (p.visibility ?? 1) >= .5)) return 0
  const width = Math.abs(a.x - b.x)
  if (width < .045) return 0
  const gap = Math.hypot(l.x - r.x, (l.y - r.y) / aspect) / width
  const t = Math.max(0, Math.min(1, (.82 - gap) / .45))
  return t * t * (3 - 2 * t)
}

// Work in pixels, so a rotation has the same radius in both axes.
export function characterArms(joint: (index: number) => Joint, scale: number, maiden: boolean, contact: number) {
  const center = mix(joint(11), joint(12), .5)
  const overhead = Math.max(joint(15).y, joint(16).y) < center.y - .25 * scale
  const arms: Joint[] = []
  for (const i of [11, 12]) {
    const shoulder = joint(i)
    const elbow = joint(i + 2)
    const wrist = joint(i + 4)
    const side = shoulder.x < center.x ? -1 : 1
    const upper = Math.min(maiden ? .84 : .92, scale * (maiden ? .64 : .69) /
      Math.max(1, Math.hypot(elbow.x - shoulder.x, elbow.y - shoulder.y)))
    const lower = Math.min(maiden ? .75 : .92, scale * (maiden ? .59 : .65) /
      Math.max(1, Math.hypot(wrist.x - elbow.x, wrist.y - elbow.y)))
    const pivot = mix(shoulder, elbow, upper)
    const hand = { x: pivot.x + (wrist.x - elbow.x) * lower, y: pivot.y + (wrist.y - elbow.y) * lower }
    arms[i] = shoulder
    arms[i + 2] = mix(pivot, {
      x: center.x + side * scale * (overhead ? .73 : .77),
      y: center.y + scale * (overhead ? -.68 : .48),
    }, contact)
    arms[i + 4] = mix(hand, {
      x: center.x + side * scale * .075,
      y: center.y + scale * (overhead ? -1.10 : .24),
    }, contact)
  }
  return arms
}
