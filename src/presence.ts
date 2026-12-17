import type { Point } from './motion.ts'

export type CameraTask = 'one-arm' | 'two-arms' | 'hips'
export const waitingMessage = 'Move into frame so the camera can see your shoulders and arms.'

export function framingHint(points: Point[], task: CameraTask) {
  const seen = (i: number) => {
    const p = points[i]
    return !!p && (p.visibility ?? 1) >= .5 &&
      p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1
  }
  if (!points.length) return waitingMessage
  if (!seen(11) || !seen(12)) return 'Step back until both shoulders are visible.'
  if (Math.abs(points[11].x - points[12].x) <= .045) return 'Face the camera and move closer.'
  if (task === 'hips') return seen(23) && seen(24) ? '' : 'Step back until both hips are visible.'
  const left = seen(13) && seen(15)
  const right = seen(14) && seen(16)
  if (left && right) return ''
  if (task === 'one-arm') return left || right ? '' : 'Show the elbow and wrist of one arm.'
  if (!left && !right) return 'Show both elbows and wrists.'
  return left ? 'Show your right elbow and wrist.' : 'Show your left elbow and wrist.'
}

export class CameraPresence {
  private lastSeen = -Infinity
  private confirming = false
  active = false
  hint: string = waitingMessage

  get holding() { return this.active && !this.confirming }

  reset() {
    this.lastSeen = -Infinity
    this.confirming = this.active = false
    this.hint = waitingMessage
  }

  update(points: Point[], time: number, task: CameraTask = 'one-arm'): 'waiting' | 'hold' | 'track' {
    if (time - this.lastSeen > 250) this.reset()
    const missing = framingHint(points, task)
    if (missing) {
      this.hint = missing
      this.confirming = false
      return this.active ? 'hold' : 'waiting'
    }
    this.lastSeen = time
    this.active ||= this.confirming
    this.confirming = true
    if (this.active) this.hint = ''
    return this.active ? 'track' : 'waiting'
  }
}
