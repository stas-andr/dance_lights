import { pointingLessons, pointingPracticeFrames } from './pointing-practice.ts'
import { replayGesture } from './gesture-replay.ts'
import { frameMs, type Gesture } from './gestures.ts'

import { effectCycle, stepPointingColor, initialPointingColor } from './pointing.ts'

export const demoExamples: [Gesture, string, string][] = [
  ['arm-wave', 'Make an arm wave', 'Pass a wave from wrist to wrist. The garland ripples with you.'],
  ['clap-and-spread', 'Clap and spread', 'Clap to gather the lights. Clap twice to change palette. Spread your hands to send them back out.'],
  ['across-chest-sweep', 'Sweep across your chest', 'Sweep one hand sideways and back for one repetition.'],
  ['raise-both-in-order', 'Raise your hands', 'Raise either hand to light its half. Raise both to light the whole string, then lower them one at a time.'],
  ['hip-weight-shift', 'Send a hip pulse', 'Shift your hips sideways to send a light pulse. Return to center and repeat in the same direction to build a combo.'],
]

export type Effect = 'steady' | 'span' | 'dance'
export const pointingExamples = {
  steady: [pointingLessons[0], pointingLessons[1], pointingLessons[2]],
  span: [pointingLessons[1], pointingLessons[0]],
} as const

const captions = {
  steady: ['One hand', 'Two hands', 'Palette change'],
  span: ['Stretch the ribbon', 'From the edge'],
  dance: ['Arm wave', 'Clap and open', 'Hand sweep', 'Hand raises', 'Hip sway'],
}

export function demoChapter(effect: Effect, index: number) {
  const total = effect === 'dance' ? demoExamples.length : pointingExamples[effect].length
  const step = ((index % total) + total) % total
  return { effect, step, total, caption: captions[effect][step] }
}
type Frame = ReturnType<typeof pointingPracticeFrames>[number] |
  (ReturnType<typeof replayGesture>[number] & { palette: number })

export function makeShowcase() {
  const [aim, stretch, color, switchMode] = pointingLessons
  const clips: { effect: Effect, title: string, hint: string, frames: Frame[], step: number, total: number, switchTo?: Effect, contact?: number }[] = []
  function add(effect: Effect, title: string, hint: string, frames: Frame[], step = 0, total = 1) {
    clips.push({ effect, title, hint, frames, step, total })
  }
  function transition(from: Effect, palette: number) {
    const frames = pointingPracticeFrames(switchMode, from === 'span' ? 'span' : 'steady', palette, from === 'dance')
    // Slow down the demonstration without changing the detector's timing.
    const guide = frames.slice(0, 36).flatMap(frame => frame.patternChanged
      ? [frame, ...Array(6).fill(null).map(() => ({ ...frame, patternChanged: false }))]
      : [frame, frame])
    const switchTo = effectCycle[(effectCycle.indexOf(from) + 1) % effectCycle.length]
    clips.push({ effect: from, title: switchMode.title, hint: switchMode.hint, frames: guide,
      step: 0, total: 1, switchTo, contact: guide.findIndex(frame => frame.patternChanged) })
  }

  // Lead with a short wave, then follow the same order as the camera controls.
  let palette = initialPointingColor
  const danceClips = demoExamples.map(([gesture, title, hint]) => {
    const frames = replayGesture(gesture === 'hip-weight-shift' ? 'hip-combo' : gesture === 'clap-and-spread' ? 'double-clap' : gesture, 1, false,
      { shoulderSteps: false }).map((frame, i) => {
      palette = stepPointingColor(palette, Boolean(frame.motion.clap), i * frameMs)
      return { ...frame, palette: palette.index }
    })
    const start = gesture === 'raise-both-in-order' ? 4 : 7
    return { title, hint, frames: frames.slice(start, start + 60) }
  })
  const wave = danceClips[0]
  add('dance', wave.title, wave.hint, wave.frames.slice(8, 48).map(frame => ({ ...frame, palette: 5 })))
  transition('dance', 5)
  add('steady', aim.title, aim.hint, pointingPracticeFrames(aim, 'steady', 5).slice(9, 69), 0, 3)
  add('steady', 'Aim with both hands', 'Three bulbs light up wherever you point.',
    pointingPracticeFrames(stretch, 'steady', 5).slice(9, 69), 1, 3)
  add('steady', color.title, color.hint, pointingPracticeFrames(color, 'steady', 5).slice(12, 72), 2, 3)
  transition('steady', 0)
  add('span', stretch.title, stretch.hint, pointingPracticeFrames(stretch).slice(9, 69), 0, 2)
  add('span', 'Pull light from the opposite end', 'Two hands set the ends. One hand lights from the opposite end to where you point.',
    pointingPracticeFrames(aim, 'span').slice(9, 69), 1, 2)
  transition('span', 0)
  danceClips.forEach(({ title, hint, frames }, step) => {
    add('dance', title, hint, frames, step, danceClips.length)
  })

  const timeline = clips.flatMap((clip, index) => clip.frames.map((current, i) => ({ ...clip, index, current,
    switched: clip.contact !== undefined && i >= clip.contact })))
  const starts = clips.map((_, index) => timeline.findIndex(frame => frame.index === index))
  const highlights = ['Make an arm wave', aim.title, stretch.title, 'Clap and spread', 'Send a hip pulse']
    .flatMap(title => timeline.filter(frame => frame.title === title && frame.total > 1))
  function show(ms: number, recording = false) {
    const frames = recording ? highlights : timeline
    return frames[Math.floor(Math.max(0, ms) / frameMs) % frames.length]
  }
  show.duration = timeline.length * frameMs
  show.seek = (index: number, step: number) => starts[(Math.max(0, index) + step + clips.length) % clips.length] * frameMs
  return show
}
