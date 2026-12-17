import { defaultTravel, fitTravel, HandTravel } from './clap-profile.ts'
import { MotionTracker, type Point } from './motion.ts'

const tasks = [
  { hand: 'left', direction: 'in', cue: 'Left hand → centre' },
  { hand: 'left', direction: 'out', cue: '← Left hand out' },
  { hand: 'right', direction: 'in', cue: 'Centre ← right hand' },
  { hand: 'right', direction: 'out', cue: 'Right hand out →' },
  ...Array.from({length: 3}, () => ({ hand: 'both', direction: 'clap', cue: '→ One chest clap ←' } as const)),
] as const
const readyMs = 3000
const actionMs = 2500

type Frame = {
  time: number
  aspect: number
  sensitivity: number
  points: Point[]
  detected: ReturnType<MotionTracker['update']>
}
type Attempt = {
  step: number
  expected: typeof tasks[number]
  result: 'accepted' | 'retry' | 'interrupted'
  peak: number
  frames: Frame[]
}

export function setupHandTraining(tracker: MotionTracker, t: (label: string) => string) {
  const key = 'dance-lights.clapTravel.v1'
  const panel = document.getElementById('hand-training')!
  const title = document.getElementById('hand-task')!
  const hint = document.getElementById('hand-progress')!
  const phase = document.getElementById('hand-phase')!
  const save = document.getElementById('hand-save') as HTMLAnchorElement
  const reset = document.getElementById('hand-reset')!
  const travel = new HandTravel()
  const detector = new MotionTracker({ shoulderSteps: false })
  const sweeps: number[] = [], claps: number[] = []
  let attempts: Attempt[] = []
  let frames: Frame[] = []
  let running = false
  let start: number | undefined
  let last = 0, peak = 0, left = 0, right = 0
  let retry = false
  try {
    const saved = Number(localStorage.getItem(key))
    if (saved >= .05 && saved <= .55) tracker.minimumTravel = saved
  } catch { /* Storage is optional. */ }
  reset.hidden = tracker.minimumTravel === defaultTravel

  function restart() {
    start = undefined
    last = peak = left = right = 0
    frames = []
    detector.reset()
    travel.reset()
  }
  function close() {
    running = false
    panel.hidden = true
    attempts = []
    restart()
  }
  document.getElementById('hand-cancel')!.onclick = close
  reset.onclick = () => {
    close()
    tracker.minimumTravel = defaultTravel
    reset.hidden = true
    try { localStorage.removeItem(key) } catch { /* Session only. */ }
  }
  function store(result: Attempt['result']) {
    const index = sweeps.length + claps.length
    if (frames.length) attempts.push({step: index + 1, expected: tasks[index], result, peak, frames})
    restart()
  }
  function wait(message = 'Show both wrists') {
    if (!running) return
    store('interrupted')
    phase.textContent = ''
    title.textContent = t(message)
    hint.textContent = ''
  }
  function finish() {
    running = false
    phase.textContent = '7 / 7'
    const value = fitTravel(sweeps, claps)
    const trace = {version: 1, type: 'hand-training', previousThreshold: tracker.minimumTravel,
      fittedThreshold: value ?? null, timeUnit: 'ms', attempts}
    const blob = new Blob([JSON.stringify(trace)], {type: 'application/json'})
    attempts = []
    if (save.href) URL.revokeObjectURL(save.href)
    save.href = URL.createObjectURL(blob)
    save.download = 'hand-training-' + Date.now() + '.json'
    save.hidden = false
    save.click()
    if (value === undefined) {
      title.textContent = t('Try training again')
      hint.textContent = t('Settings unchanged')
      return
    }
    tracker.minimumTravel = value
    reset.hidden = false
    title.textContent = t('Training complete')
    try {
      localStorage.setItem(key, String(value))
      hint.textContent = t('Saved in this browser')
    } catch { hint.textContent = t('This session only') }
  }
  return {
    close, wait,
    get running() { return running },
    begin() {
      sweeps.length = claps.length = 0
      attempts = []
      restart()
      detector.minimumTravel = tracker.minimumTravel
      retry = false
      save.hidden = true
      panel.hidden = false
      running = true
      wait()
    },
    update(points: Point[], time: number, aspect: number, sensitivity = 1) {
      if (!running) return
      if (time - last > 350) store('interrupted')
      const sample = travel.update(points, time, aspect)
      if (!sample) return wait()
      last = time
      start ??= time
      const elapsed = time - start
      const index = sweeps.length + claps.length
      const task = tasks[index]
      const clap = task.hand === 'both'
      title.textContent = t(task.cue)
      const remaining = readyMs - elapsed
      if (remaining > 0) {
        phase.textContent = (index + 1) + '/7 · ' + t(retry ? 'Try again' : 'Get ready') + ' · ' + Math.ceil(remaining / 1000)
        hint.textContent = t(clap ? 'Hands apart at chest height' : task.direction === 'in'
          ? 'Start at your side. Keep the other hand still.' : 'Start at your chest. Keep the other hand still.')
        travel.reset()
        return
      }
      phase.textContent = (index + 1) + '/7 · ' + t('Go')
      hint.textContent = t(clap ? 'Clap once and spread your hands' : 'One sweep. Stop there.')
      const detected = detector.update(points, time, aspect, sensitivity)
      frames.push({time: elapsed - readyMs, aspect, sensitivity, detected,
        points: points.map(({x, y, visibility}) => ({x, y, visibility}))})
      left = Math.max(left, sample.left)
      right = Math.max(right, sample.right)
      if (sample.gap <= .5) peak = Math.max(peak, sample.closing)
      if (elapsed < readyMs + actionMs) return
      const [active, other] = task.hand === 'left' ? [left, right] : [right, left]
      const first = frames[0].points
      const wrist = task.hand === 'left' ? 15 : 16
      const towards = task.hand === 'left' ? first[12].x - first[11].x : first[11].x - first[12].x
      const distance = (points[wrist].x - first[wrist].x) / towards
      const correctDirection = task.direction === 'in' ? distance >= .3 : distance <= -.3
      retry = clap ? peak < .16 : active < .4 || active < other * 1.5 || !correctDirection
      const score = peak
      store(retry ? 'retry' : 'accepted')
      if (!retry) (clap ? claps : sweeps).push(score)
      if (sweeps.length + claps.length === tasks.length) finish()
    },
  }
}
