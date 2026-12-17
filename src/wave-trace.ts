import { MotionTracker, type Point } from './motion.ts'

export type WaveFrame = {
  time: number
  aspect: number
  sensitivity: number
  points: Point[]
  reset: boolean
  detected: number
  dancing: boolean
}

export function replayWave(frames: WaveFrame[]) {
  const tracker = new MotionTracker({ shoulderSteps: false })
  return frames.map(frame => {
    if (frame.reset) tracker.reset()
    return tracker.update(frame.points, frame.time, frame.aspect, frame.sensitivity).wave ?? 0
  })
}

export function setupWaveTrace(t: (label: string) => string, reset: () => void) {
  const panel = document.getElementById('wave-panel')!
  const label = document.getElementById('wave-label')!
  const save = document.querySelector<HTMLAnchorElement>('#wave-save')!
  const close = document.getElementById('wave-close')!
  const menu = document.querySelector<HTMLDetailsElement>('#settings-menu')!
  let frames: WaveFrame[] = []
  let timer = 0
  let pendingReset = false
  let expected = true
  let start = 0

  function dismiss() {
    clearInterval(timer)
    timer = 0
    panel.hidden = true
    frames = []
    if (save.href) URL.revokeObjectURL(save.href)
    save.removeAttribute('href')
    save.hidden = true
  }
  close.onclick = dismiss
  function refresh() {
    if (panel.hidden) return
    if (!frames.length) label.textContent = t(timer ? 'Waiting for pose' : 'No pose captured')
    else if (!timer) label.textContent = t('Waves detected') + ' · ' + frames.filter(f => f.detected).length
  }
  function end() {
    if (!timer) return
    clearInterval(timer)
    timer = 0
    refresh()
    if (!frames.length) return
    const blob = new Blob([JSON.stringify({ version: 1, expected, frames })], {type: 'application/json'})
    save.href = URL.createObjectURL(blob)
    save.download = (expected ? 'wave-' : 'no-wave-') + Date.now() + '.json'
    save.hidden = false
    save.click()
  }
  function begin(positive: boolean) {
    dismiss()
    menu.open = false
    panel.hidden = false
    expected = positive
    label.textContent = t('Waiting for pose')
    const tick = () => {
      if (!frames.length) return
      const left = Math.ceil(8 - (performance.now() - start) / 1000)
      if (left <= 0) return end()
      label.textContent = t(positive ? 'One wave' : 'No wave') + ' · ' + left + ' · ' + frames.length + ' ' + t('frames')
    }
    timer = window.setInterval(tick, 100)
    tick()
  }
  document.getElementById('wave-positive')!.onclick = () => begin(true)
  document.getElementById('wave-negative')!.onclick = () => begin(false)
  return {
    end, dismiss, refresh,
    reset() { pendingReset = true },
    beforeFrame(time: number) {
      if (!timer || frames.length) return
      reset()
      pendingReset = true
      start = time
    },
    capture(time: number, points: Point[], aspect: number, sensitivity: number, detected: number, dancing: boolean) {
      if (!timer) return
      frames.push({ time: time - start, aspect, sensitivity, detected, dancing, reset: pendingReset,
        points: points.map(({ x, y, visibility }) => ({ x, y, visibility })) })
      pendingReset = false
    },
  }
}
