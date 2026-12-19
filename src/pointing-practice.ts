import { centeredDemoPose } from './demo.ts'
import { frameMs, gesturePose } from './gestures.ts'
import { ledCount } from './lighting.ts'
import { MotionTracker, type Point } from './motion.ts'
import { initialPointingControls, pointingAim, paletteHue, stepPointingControls,
  stepPointingLights, type PointingAim } from './pointing.ts'

export const pointingLessons = [
  { goal: 'aim', pattern: 'steady', title: 'Aim with one hand',
    hint: 'Point at the garland and move three lights sideways. Lower your hand before the next try.' },
  { goal: 'span', pattern: 'span', title: 'Stretch the light ribbon',
    hint: 'Aim with both hands, then move them apart to stretch the lit section. Lower them and repeat.' },
  { goal: 'color', pattern: 'steady', title: 'Clap twice to change palette',
    hint: 'Clap twice, then point again to see the new palette.' },
  { goal: 'effect', pattern: 'steady', title: 'Clap overhead to switch effects',
    hint: 'Raise both hands above your head, clap once and spread them apart.' },
] as const

export const pointingTutorials = {
  steady: pointingLessons[0],
  span: pointingLessons[1],
} as const
export type PointingLesson = typeof pointingLessons[number]

export class PointingPractice {
  static readonly target = 2
  repetitions = 0
  private firstCenter?: number
  private narrowest?: number
  private needsRelease = false

  readonly lesson: PointingLesson

  constructor(lesson: PointingLesson) {
    this.lesson = lesson
  }

  get complete() {
    return this.repetitions >= PointingPractice.target
  }

  pause() {
    this.firstCenter = this.narrowest = undefined
    this.needsRelease = false
  }

  advance(aim: PointingAim, colorChanged: boolean, patternChanged: boolean) {
    if (this.complete) return
    if (this.lesson.goal === 'color' || this.lesson.goal === 'effect') {
      if (this.lesson.goal === 'color' ? colorChanged : patternChanged) this.repetitions++
      return
    }
    if (!aim.centers.length) {
      this.needsRelease = false
      this.firstCenter = undefined
      this.narrowest = undefined
      return
    }
    if (this.needsRelease) return
    const [first, second] = aim.centers
    if (this.lesson.goal === 'aim' && aim.singleHand) {
      this.firstCenter ??= first
      if (Math.abs(first - this.firstCenter) < 4) return
    } else if (this.lesson.goal === 'span' && second !== undefined) {
      const gap = second - first
      this.narrowest = Math.min(gap, this.narrowest ?? gap)
      if (gap - this.narrowest < 4) return
    } else {
      return
    }
    this.repetitions++
    this.needsRelease = true
  }
}

function progress(time: number, start: number, duration: number) {
  const fraction = Math.min(1, Math.max(0, (time - start) / duration))
  return fraction * fraction * (3 - 2 * fraction)
}

function guidePose(lesson: PointingLesson, time: number, twoPointers: boolean): Point[] {
  const pose = lesson.goal === 'color' ? gesturePose('double-clap', Math.max(0, time - 450)) : centeredDemoPose()
  const place = (index: number, x: number, y: number) => { pose[index] = { x, y, visibility: 1 } }
  for (const [side, sign] of [[0, -1], [1, 1]] as const) {
    if (lesson.goal !== 'color') {
      place(11 + side, 0.5 + sign * 0.09, 0.34)
      place(13 + side, 0.5 + sign * 0.16, 0.55)
      place(15 + side, 0.5 + sign * 0.17, 0.68)
    }
    const elbow = pose[13 + side]
    const wrist = pose[15 + side]
    if (lesson.goal === 'effect') {
      const rise = progress(time, 200, 560) - progress(time, 1200, 540)
      const close = progress(time, 760, 190) - progress(time, 1030, 170)
      place(13 + side, elbow.x + sign * (0.045 * rise - 0.065 * close), elbow.y - 0.35 * rise)
      place(15 + side, wrist.x + sign * (0.03 * rise - 0.19 * close + 0.12 * Math.sin(Math.PI * rise)),
        wrist.y - 0.60 * rise)
    }
    const lift = lesson.goal === 'color' ? progress(time, 2750, 320) - progress(time, 3630, 280)
      : lesson.goal === 'effect' ? progress(time, 1820, 330) - progress(time, 3550, 320)
      : progress(time, 350, 340) - progress(time, 3340, 320)
    if (twoPointers) {
      // Sweep separate halves with a slight delay so this reads differently from stretching a ribbon.
      const local = time - side * 220
      const outward = progress(local, 680, 760) - progress(local, 1820, 940)
      const target = 0.5 + sign * (0.13 + 0.245 * outward)
      const x = elbow.x + sign * (0.035 + 0.028 * outward) * lift
      const y = elbow.y - (0.09 + 0.075 * outward) * lift
      place(13 + side, x, y)
      place(15 + side, wrist.x + (x + (target - x) * 0.56 - wrist.x) * lift,
        wrist.y + (y + (0.08 - y) * 0.56 - wrist.y) * lift)
      continue
    }
    if (side === 1 && lesson.goal !== 'span') continue
    const sweep = progress(time, 950, 650) - progress(time, 2350, 620)
    const target = lesson.goal === 'span' ? 0.5 + sign * (0.095 + 0.29 * sweep) : 0.66 - 0.48 * sweep
    const aimX = elbow.x + (target - elbow.x) * 0.53
    const aimY = elbow.y + (0.08 - elbow.y) * 0.53
    const start = pose[15 + side]
    place(15 + side, start.x + (aimX - start.x) * lift, start.y + (aimY - start.y) * lift)
  }
  return pose
}

export function pointingPracticeFrames(lesson: PointingLesson, pattern: typeof initialPointingControls.pattern = lesson.pattern,
  colorIndex = 0, dancing = false, twoPointers = false) {
  const tracker = new MotionTracker({ shoulderSteps: false })
  let controls: typeof initialPointingControls = { ...initialPointingControls, pattern, dancing,
    color: { ...initialPointingControls.color, index: colorIndex } }
  let lights = Array<number>(ledCount).fill(0)
  return Array.from({ length: 80 }, (_, frame) => {
    const time = frame * frameMs
    const pose = guidePose(lesson, time, twoPointers)
    const sample = tracker.update(pose, time, 4 / 3)
    const next = stepPointingControls(controls, pose, Boolean(sample.clap), time, 4 / 3)
    const patternChanged = next.dancing !== controls.dancing || next.pattern !== controls.pattern
    const colorChanged = next.color.index !== controls.color.index
    controls = next
    const aim = next.overhead ? { centers: [] } : pointingAim(pose, ledCount, controls.pattern)
    lights = stepPointingLights(lights, aim.centers, frameMs, controls.pattern, time - controls.patternStarted, aim.singleHand)
    return { pose, lights, aim, pattern: controls.pattern, clap: Boolean(sample.clap), patternChanged, colorChanged, palette: controls.color.index, hue: paletteHue(controls.color.index, 0) ?? 0 }
  })
}
