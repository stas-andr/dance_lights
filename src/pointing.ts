import type { HandSide, Point } from './motion.ts'

function tracked(point: Point | undefined): point is Point {
  return Boolean(point && (point.visibility ?? 1) >= 0.5)
}

export type PointingPattern = 'steady' | 'spark' | 'ripple' | 'span'

export interface PointingAim {
  centers: number[]
  singleHand?: HandSide
}

export const idlePointingAim: PointingAim = { centers: [] }

export function pointingAim(points: Point[], bulbCount: number, pattern: PointingPattern = 'steady'): PointingAim {
  const centers: number[] = []
  let lastHand: HandSide | undefined
  const inset = pattern === 'span' ? 0 : 1
  for (const [hand, shoulderIndex, elbowIndex, wristIndex] of [['left', 11, 13, 15], ['right', 12, 14, 16]] as const) {
    const [shoulder, elbow, wrist] = [points[shoulderIndex], points[elbowIndex], points[wristIndex]]
    if (!tracked(shoulder) || !tracked(elbow) || !tracked(wrist)) continue
    const dx = wrist.x - elbow.x
    const dy = elbow.y - wrist.y
    // A hanging arm does not point. A nearly horizontal arm can target either end.
    if (Math.hypot(dx, dy) < 0.04 || dy < -Math.abs(dx) * 0.25 ||
      wrist.y > shoulder.y + 0.08) continue
    const projection = Math.max(0, wrist.y - 0.08) / Math.max(dy, 0.045)
    const x = 1 - (wrist.x + dx * projection)
    const center = Math.round(x * (bulbCount - 1))
    centers.push(Math.max(inset, Math.min(bulbCount - 1 - inset, center)))
    lastHand = hand
  }
  return {
    centers: (pattern === 'span' ? centers : [...new Set(centers)]).sort((a, b) => a - b),
    singleHand: centers.length === 1 ? lastHand : undefined,
  }
}

function rippleLevel(index: number, centers: number[], bulbCount: number, effectTime: number) {
  const [first, second] = centers
  const phase = effectTime % 1300 / 1300
  if (second !== undefined) {
    const travel = 1 - Math.abs(phase * 2 - 1)
    const position = first + (second - first) * travel
    return Math.max(0, 1 - Math.abs(index - position) / 1.55)
  }
  const radius = phase * (Math.max(first, bulbCount - 1 - first) + 2)
  const distance = Math.abs(index - first)
  const fade = 1 - 0.6 * phase
  return Math.max(0, 1 - Math.abs(distance - radius) / 1.5) * fade
}

export function stepPointingLights(previous: number[], centers: number[], elapsed: number,
  pattern: PointingPattern = 'steady', effectTime = 0, singleHand?: HandSide) {
  // Fast attack, shorter trails while aiming, and a soft fade when the arms drop.
  const aimBlend = (level: number, target: number) =>
    followTarget(level, target, elapsed, target > level ? 26 : centers.length ? 48 : 75)
  if (pattern === 'span' && centers.length) {
    const [first, second = singleHand === 'left' ? previous.length - 1 : 0] = centers
    const start = Math.min(first, second)
    const end = Math.max(first, second)
    return previous.map((level, index) => aimBlend(level, index >= start && index <= end ? 1 : 0))
  }
  return previous.map((level, index) => {
    const aimed = centers.some(center => Math.abs(index - center) <= 1) ? 1 : 0
    if (pattern === 'steady') return aimBlend(level, aimed)
    const target = pattern === 'ripple' && centers.length
      ? Math.max(aimed * 0.38, rippleLevel(index, centers, previous.length, effectTime)) : aimed
    // Spark follows the current aim quickly and leaves a fading trace behind it.
    const smoothing = pattern === 'spark' ? (target > level ? 36 : 240) : 75
    return followTarget(level, target, elapsed, smoothing)
  })
}

function followTarget(level: number, target: number, elapsed: number, smoothing: number) {
  const next = level + (target - level) * (1 - Math.exp(-elapsed / smoothing))
  return Math.abs(next - target) < 0.003 ? target : next
}

// null is a white bulb, independent of the palette's accent hue.
export const pointingColors = [
  { name: 'Christmas', hues: [38, 347, 158, 268, 197] },
  { name: 'Gold', hues: [46] },
  { name: 'Ice', hues: [215, null, 185, null] },
  { name: 'Candy cane', hues: [355, null] },
  { name: 'Northern lights', hues: [145, 177, 210, 270, 325] },
  { name: 'Rainbow', hues: [0, 28, 55, 125, 210, 275] },
]

export function paletteHue(palette: number, bulb: number) {
  const hues = pointingColors[palette].hues
  return hues[bulb % hues.length]
}

export function paletteSwatch(index: number) {
  const colors = pointingColors[index].hues.map(h => h === null ? '#fff' : `hsl(${h} 95% 65%)`)
  if (colors.length === 1) return colors[0]
  return 'linear-gradient(115deg, ' + colors.map((c, i) =>
    `${c} ${100 * i / colors.length}% ${100 * (i + 1) / colors.length}%`).join(', ') + ')'
}

export const initialPointingColor = { index: 0, lastClap: -Infinity }

export function stepPointingColor(state: typeof initialPointingColor, clap: boolean, time: number) {
  if (!clap || time - state.lastClap < 200) return state
  if (time - state.lastClap > 800) return { ...state, lastClap: time }
  return { index: (state.index + 1) % pointingColors.length, lastClap: -Infinity }
}

export const effectCycle = ['steady', 'span', 'dance'] as const
export const initialPointingGesture = { openAt: -Infinity, overhead: false }
export const initialPointingControls = {
  ...initialPointingGesture, dancing: false, color: initialPointingColor, pattern: 'steady' as PointingPattern, patternStarted: 0,
}

export function stepPointingControls(state: typeof initialPointingControls, points: Point[], clap: boolean,
  time: number, aspect = 1) {
  const [a, b, left, right] = [points[11], points[12], points[15], points[16]]
  const width = Math.abs(a?.x - b?.x)
  if (tracked(a) && tracked(b) && tracked(left) && tracked(right) && width >= 0.055) {
    const eyes = tracked(points[2]) && tracked(points[5]) ? (points[2].y + points[5].y) / 2
      : tracked(points[0]) ? points[0].y - width * aspect * 0.08 : (a.y + b.y) / 2 - width * aspect * 0.5
    if (Math.max(left.y, right.y) <= eyes) {
      const gap = Math.hypot(left.x - right.x, (left.y - right.y) / aspect) / width
      // Require a recent wide opening at head height before each contact.
      if (gap <= 0.30 && time - state.openAt <= 350) {
        const current = state.dancing ? 'dance' : state.pattern
        const effect = effectCycle[(effectCycle.findIndex(key => key === current) + 1) % effectCycle.length]
        const pattern = effect === 'dance' ? state.pattern : effect
        return { ...state, color: { ...state.color, lastClap: -Infinity }, dancing: effect === 'dance', pattern, patternStarted: time, openAt: -Infinity, overhead: true }
      }
      return { ...state, openAt: gap >= 0.65 ? time : state.openAt, overhead: gap <= 0.30 }
    }
  }
  return { ...state, ...initialPointingGesture, color: stepPointingColor(state.color, clap, time) }
}
