import { pointingPracticeFrames, pointingTutorials } from './pointing-practice.ts'
import { replayGesture } from './gesture-replay.ts'
import { frameMs, type Gesture } from './gestures.ts'

import { stepPointingColor, initialPointingColor } from './pointing.ts'

export const demoExamples: [Gesture, string, string][] = [
  ['arm-wave', 'Make an arm wave', 'Pass a wave from wrist to wrist. The garland ripples with you.'],
  ['clap-and-spread', 'Clap and spread', 'Clap to gather the lights. Clap twice to change palette. Spread your hands to send them back out.'],
  ['across-chest-sweep', 'Sweep across your chest', 'Sweep one hand sideways and back for one repetition.'],
  ['raise-both-in-order', 'Raise your hands', 'Raise either hand to light its half. Raise both to light the whole string, then lower them one at a time.'],
  ['hip-weight-shift', 'Send a hip pulse', 'Shift your hips sideways to send a light pulse. Return to center and repeat in the same direction to build a combo.'],
]

export type Effect = 'steady' | 'span' | 'dance'
const captions = {
  steady: ['Each hand guides three lights'],
  span: ['Lights glow between your hands'],
  dance: ['Arm wave', 'Clap and open', 'Hand sweep', 'Hand raises', 'Hip sway'],
}

export function demoChapter(effect: Effect, index: number) {
  const total = captions[effect].length
  const step = ((index % total) + total) % total
  return { effect, step, total, caption: captions[effect][step] }
}
type Frame = ReturnType<typeof pointingPracticeFrames>[number] |
  (ReturnType<typeof replayGesture>[number] & { palette: number })

export function demoPointingFrames(effect: 'steady' | 'span', palette: number) {
  return pointingPracticeFrames(pointingTutorials[effect], effect, palette, false, effect === 'steady')
}

export function makeShowcase() {
  const { span: stretch } = pointingTutorials
  const clips: { effect: Effect, title: string, hint: string, frames: Frame[], step: number, total: number }[] = []
  function add(effect: Effect, title: string, hint: string, frames: Frame[], step = 0, total = 1) {
    clips.push({ effect, title, hint, frames, step, total })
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
  add('steady', 'Aim with both hands', captions.steady[0], demoPointingFrames('steady', 5).slice(9, 69))
  add('span', stretch.title, stretch.hint, demoPointingFrames('span', 5).slice(9, 69))
  danceClips.forEach(({ title, hint, frames }, step) => {
    add('dance', title, hint, frames, step, danceClips.length)
  })

  const timeline = clips.flatMap((clip, index) => clip.frames.map(current => ({ ...clip, index, current })))
  const starts = clips.map((_, index) => timeline.findIndex(frame => frame.index === index))
  const highlights = ['Make an arm wave', 'Aim with both hands', stretch.title, 'Clap and spread', 'Send a hip pulse']
    .flatMap(title => timeline.filter(frame => frame.title === title && frame.index !== 0))
  function show(ms: number, recording = false) {
    const frames = recording ? highlights : timeline
    return frames[Math.floor(Math.max(0, ms) / frameMs) % frames.length]
  }
  show.duration = timeline.length * frameMs
  show.seek = (index: number, step: number) => starts[(Math.max(0, index) + step + clips.length) % clips.length] * frameMs
  return show
}
