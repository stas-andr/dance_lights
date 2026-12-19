import { centeredDemoPose } from './demo.ts'

export const frameMs = 50
export const frameCount = 80
export const gestures = [
  'forearm-right', 'forearm-left', 'forearm-reverse', 'forearm-slow', 'raised-arm-sweep',
  'across-chest-sweep', 'across-chest-jitter', 'across-chest-occlusion', 'sweep-during-weight-shift',
  'lean-with-still-arms', 'sweep-during-lean',
  'forearm-small', 'forearm-lift', 'wrist-pivot', 'wrist-flick-right', 'wrist-flick-left',
  'head-turn', 'body-sway', 'short-swipe', 'counter-swipe', 'vertical-lift', 'vertical-cropped',
  'diagonal-lift', 'vertical-during-trail', 'cross-body-diagonal',
  'cross-body-down', 'stationary-jitter', 'short-swipe-left',
  'subtle-body-sway', 'vertical-body-drift', 'vertical-arm-drift',
  'double-clap', 'clap-and-spread', 'raise-left-and-right', 'raise-both-in-order', 'raise-both-together', 'shoulder-step',
  'hip-step', 'hip-combo', 'hip-weight-shift', 'hip-occlusion', 'hip-distant', 'hip-after-lean',
  'hip-leads-shoulders', 'hips-and-shoulders-together', 'arm-wave', 'arm-wave-above-shoulders', 'arm-wave-cropped', 'arm-wave-transfer', 'speed-changing-swipe',
  'hip-side-compression', 'hip-symmetric-compression',
  'hip-angle-race', 'hip-equal-angles',
  'hip-with-passive-hands', 'hip-rock-relaxed-arms',
  'all-gestures',
] as const
export type Gesture = (typeof gestures)[number]

export const gestureSequence = [
  { gesture: 'hip-with-passive-hands', duration: 4000, label: 'Hip shifts and arm sweep' },
  { gesture: 'counter-swipe', duration: 3250, label: 'Sweep and reverse' },
  { gesture: 'clap-and-spread', duration: 3400, label: 'Clap and spread' },
  { gesture: 'raise-both-in-order', duration: 4300, label: 'Raise and lower both hands' },
  { gesture: 'vertical-lift', duration: 3800, label: 'Raise and lower brightness' },
  { gesture: 'arm-wave', duration: 4200, label: 'Rainbow arm wave' },
] as const
export const sequenceDuration = gestureSequence.reduce((total, segment) => total + segment.duration, 0)

function progress(time: number, start: number, duration: number) {
  const t = Math.max(0, Math.min(1, (time - start) / duration))
  return t * t * (3 - 2 * t)
}

const pairedJoints = [
  [1, 4], [2, 5], [3, 6], [7, 8], [9, 10], [11, 12], [13, 14], [15, 16],
  [17, 18], [19, 20], [21, 22], [23, 24], [25, 26], [27, 28], [29, 30], [31, 32],
]

function mirrorPose(pose: ReturnType<typeof centeredDemoPose>) {
  for (const point of pose) point.x = 1 - point.x
  for (const [left, right] of pairedJoints) {
    [pose[left], pose[right]] = [pose[right], pose[left]]
  }
  return pose
}

export function gesturePose(gesture: Gesture, time: number, mirrored = false) {
  const pose = originalGesturePose(gesture, time)
  return mirrored ? mirrorPose(pose) : pose
}

function originalGesturePose(gesture: Gesture, time: number): ReturnType<typeof centeredDemoPose> {
  const pose = centeredDemoPose()
  pose[15].y = pose[16].y = 0.55
  pose[13].y = pose[14].y = 0.48
  function moveArm(x: number, y: number) {
    pose[15].x += x
    pose[15].y += y
    pose[13].x += x * 0.38
    pose[13].y += y * 0.48
  }

  function lowerBody(amount: number, drift = 0) {
    for (const [index, point] of pose.entries()) {
      const weight = index < 25 ? 1 : index < 27 ? 0.35 : 0
      point.y += amount * weight
      point.x += drift * weight
    }
  }

  if (gesture === 'all-gestures') {
    let start = 0
    for (const segment of gestureSequence) {
      if (time < start + segment.duration) {
        const local = time - start
        const blend = progress(local, 0, 650) - progress(local, segment.duration - 800, 800)
        const stagePose = originalGesturePose(segment.gesture, Math.max(0, local - 450))
        return pose.map((point, index) => {
          const target = stagePose[index]
          const raisedHands = segment.gesture === 'raise-both-in-order'
          const fixedArmX = (raisedHands || segment.gesture === 'arm-wave') && index >= 13 && index <= 16
          const x = fixedArmX ? point.x : raisedHands ? 1 - target.x : target.x
          const y = raisedHands && index >= 13 && index <= 16
            ? point.y + (target.y - (index < 15 ? 0.53 : 0.64)) * 0.8
            : segment.gesture === 'arm-wave' && index >= 13 && index <= 16
              ? target.y + (index < 15 ? 0.03 : 0.08) : target.y
          return {
            x: point.x + (x - point.x) * blend,
            y: point.y + (y - point.y) * blend,
            visibility: blend > 0.5 ? target.visibility : point.visibility,
          }
        })
      }
      start += segment.duration
    }
  } else if (gesture === 'raise-left-and-right' || gesture === 'raise-both-in-order' || gesture === 'raise-both-together') {
    const together = progress(time, 550, 440) - progress(time, 2150, 440)
    const lifts = gesture === 'raise-both-together' ? [together, together]
      : gesture === 'raise-both-in-order' ? [progress(time, 350, 340) - progress(time, 1950, 320),
        progress(time, 1150, 340) - progress(time, 2750, 320)]
      : [progress(time, 350, 340) - progress(time, 1450, 320),
        progress(time, 2050, 340) - progress(time, 3200, 320)]
    for (const [index, side] of [[0, -1], [1, 1]]) {
      const lift = lifts[index]
      pose[13 + index] = { x: 0.5 + side * 0.19, y: 0.53 - lift * 0.14, visibility: 1 }
      pose[15 + index] = { x: 0.5 + side * 0.23, y: 0.64 - lift * 0.48, visibility: 1 }
    }
    for (const point of pose) point.x = 1 - point.x
  } else if (gesture === 'shoulder-step') {
    const right = progress(time, 450, 230) - progress(time, 1250, 260)
    const left = progress(time, 2000, 230) - progress(time, 2850, 260)
    pose[12].y -= right * 0.065
    pose[14].y -= right * 0.035
    pose[16].y -= right * 0.012
    pose[11].y -= left * 0.065
    pose[13].y -= left * 0.035
    pose[15].y -= left * 0.012
    pose[0].y -= Math.max(left, right) * 0.012
    for (const point of pose) point.x = 1 - point.x
  } else if (gesture === 'hip-combo') {
    const shift = progress(time, 400, 180) - progress(time, 670, 180) +
      progress(time, 970, 180) - progress(time, 1240, 180) + progress(time, 1540, 180)
    for (const index of [23, 24]) pose[index].x -= shift * 0.045
    for (const index of [25, 26]) pose[index].x -= shift * 0.018
  } else if (gesture === 'hip-angle-race' || gesture === 'hip-equal-angles') {
    const fast = progress(time, 450, 360) - progress(time, 1450, 350)
    const slow = gesture === 'hip-angle-race' ? progress(time, 450, 780) - progress(time, 1450, 350) : fast
    pose[23] = { x: pose[11].x + (gesture === 'hip-equal-angles' ? 1 : -1) * 0.045 * fast, y: 0.57, visibility: 1 }
    pose[24] = { x: pose[12].x - 0.045 * slow, y: 0.57, visibility: 1 }
  } else if (gesture === 'hip-side-compression' || gesture === 'hip-symmetric-compression') {
    const compression = progress(time, 450, 300) - progress(time, 1050, 390)
    pose[23].y -= 0.044 * compression
    pose[25].y -= 0.017 * compression
    if (gesture === 'hip-symmetric-compression') {
      pose[24].y -= 0.044 * compression
      pose[26].y -= 0.017 * compression
    }
  } else if (gesture === 'hip-leads-shoulders' || gesture === 'hips-and-shoulders-together') {
    const hips = progress(time, 500, 320) - progress(time, 1600, 360)
    const shoulders = gesture === 'hip-leads-shoulders'
      ? progress(time, 500, 750) - progress(time, 1600, 360)
      : hips
    for (const index of [23, 24]) pose[index].x -= hips * 0.05
    for (const index of [0, 11, 12, 13, 14, 15, 16]) pose[index].x -= shoulders * 0.05
  } else if (gesture === 'hip-rock-relaxed-arms') {
    const rock = progress(time, 500, 450) - progress(time, 1250, 380) -
      progress(time, 2050, 490) + progress(time, 2750, 450)
    for (const index of [23, 24]) pose[index].x -= rock * 0.04
    pose[23].y += rock * 0.032
    pose[24].y -= rock * 0.032
    for (const [index, side] of [[0, -1], [1, 1]]) {
      pose[11 + index].x += side * rock * 0.034
      pose[11 + index].y -= side * rock * 0.018
      pose[13 + index].x = pose[11 + index].x + side * 0.041
      pose[13 + index].y = pose[11 + index].y + 0.23
      pose[15 + index].x = pose[11 + index].x + side * 0.062
      pose[15 + index].y = pose[11 + index].y + 0.46
    }
  } else if (gesture === 'hip-with-passive-hands') {
    const right = progress(time, 350, 440) - progress(time, 950, 360)
    const left = progress(time, 1420, 480) - progress(time, 2080, 350)
    const weight = (right - left) * 0.055
    for (const index of [23, 24]) pose[index].x -= weight
    for (const index of [25, 26]) pose[index].x -= weight * 0.45
    for (const index of [0, 11, 12, 13, 14, 15, 16]) pose[index].x -= weight * 0.44
    const passive = progress(time, 1560, 220) - progress(time, 1970, 420)
    pose[14].x += passive * 0.019
    pose[16].x += passive * 0.048
    pose[16].y += passive * 0.024
    moveArm(-0.19 * progress(time, 2880, 380), -0.024 * progress(time, 2880, 380))
  } else if (gesture === 'hip-step' || gesture === 'hip-weight-shift' || gesture === 'hip-occlusion' ||
    gesture === 'hip-distant' || gesture === 'hip-after-lean') {
    const weightShift = gesture !== 'hip-step'
    const right = progress(time, 400, weightShift ? 760 : 420) - progress(time, 1370, 350)
    const left = progress(time, 2050, weightShift ? 760 : 420) - progress(time, 3070, 350)
    const shift = (right - left) * (gesture === 'hip-distant' ? 0.053 : gesture === 'hip-occlusion' ? 0.059 : weightShift ? 0.058 : 0.082)
    for (const index of [23, 24]) pose[index].x -= shift
    for (const index of [25, 26]) pose[index].x -= shift * 0.4
    if (weightShift) {
      for (const index of [0, 11, 12, 13, 14, 15, 16]) pose[index].x -= shift * 0.45
    }
    if (gesture === 'hip-after-lean') pose[0].x -= progress(time, 200, 250) * 0.08
    if (gesture === 'hip-occlusion' && ((time >= 550 && time < 1150) || (time >= 2200 && time < 2800))) {
      pose[24].visibility = 0.2
    }
    if (gesture === 'hip-distant') {
      return pose.map(({ x, y, visibility }, index) => ({
        x: 0.5 + (x - 0.5) * 0.27 + Math.sin(time / 51 + index) * 0.00045,
        y: 0.5 + (y - 0.5) * 0.27,
        visibility,
      }))
    }
  } else if (gesture === 'arm-wave-transfer') {
    const transfer = progress(time, 900, 480) - progress(time, 2350, 470)
    const [left, right] = [12, 11].map(index => pose[index])
    left.y += (transfer - 0.5) * 0.025
    right.y -= (transfer - 0.5) * 0.025
    pose[14] = { x: 0.80, y: left.y + transfer * 0.11, visibility: 1 }
    pose[16] = { x: 0.96, y: left.y + transfer * 0.17, visibility: 1 }
    pose[13] = { x: 0.20, y: right.y + (1 - transfer) * 0.11, visibility: 1 }
    pose[15] = { x: -0.02, y: right.y + (1 - transfer) * 0.17, visibility: 1 }
  } else if (gesture === 'arm-wave' || gesture === 'arm-wave-above-shoulders' || gesture === 'arm-wave-cropped') {
    const ripple = (start: number) => progress(time, start, 145) - progress(time, start + 155, 180)
    const higher = gesture !== 'arm-wave'
    const timing = higher ? [0, 50, 150, 210] : [0, 150, 300, 450]
    for (const [index, joint] of [16, 14, 13, 15].entries()) {
      const sign = index < 2 ? 1 : -1
      const wrist = index === 0 || index === 3
      pose[joint].x = 0.5 + sign * (wrist ? 0.30 : 0.20)
      pose[joint].y = (higher ? 0.36 : 0.45) -
        0.075 * (ripple(480 + timing[index]) + ripple(2220 + timing[3 - index]))
      pose[joint].visibility = 1
    }
    if (gesture === 'arm-wave-cropped') pose[15].x = 1.015
  } else if (gesture === 'clap-and-spread' || gesture === 'double-clap') {
    const closed = gesture === 'double-clap'
      ? progress(time, 500, 300) - progress(time, 860, 200) + progress(time, 1080, 260) - progress(time, 1700, 440)
      : progress(time, 500, 360) - progress(time, 1700, 440)
    for (const [index, side] of [[0, -1], [1, 1]]) {
      pose[13 + index] = { x: 0.5 + side * (0.22 - closed * 0.065), y: 0.44, visibility: 1 }
      pose[15 + index] = { x: 0.5 + side * (0.26 - closed * 0.23), y: 0.38, visibility: 1 }
      pose[19 + index] = { x: 0.5 + side * (0.29 - closed * 0.285), y: 0.35, visibility: 1 }
    }
  } else if (gesture === 'lean-with-still-arms' || gesture === 'sweep-during-lean') {
    const tilt = 0.35 * (progress(time, 350, 330) - progress(time, 1550, 400))
    const sweep = gesture === 'sweep-during-lean' ? progress(time, 510, 400) - progress(time, 1150, 380) : 0
    moveArm(-0.19 * sweep, 0)
    return pose.map(point => {
      const dx = point.x - 0.5
      const dy = (point.y - 0.58) * 0.75
      return {
        ...point,
        x: 0.5 + dx * Math.cos(tilt) - dy * Math.sin(tilt),
        y: 0.58 + (dx * Math.sin(tilt) + dy * Math.cos(tilt)) / 0.75,
      }
    })
  } else if (gesture === 'across-chest-sweep') {
    // One round trip per repetition, with the elbow leading the wrist slightly.
    const phase = Math.min(3000, Math.max(0, time - 300)) * Math.PI / 1500
    const swing = -Math.cos(phase)
    const angle = swing * 1.07
    const elbow = { x: .357 - .036 * Math.cos(phase + .18), y: .52 + .012 * swing, visibility: 1 }
    pose[13] = elbow
    pose[15] = { x: elbow.x + Math.sin(angle) * .152, y: elbow.y - Math.cos(angle) * .152 * 4 / 3, visibility: 1 }
    pose[14] = { x: .648, y: .50, visibility: 1 }
    pose[16] = { x: .669, y: .66, visibility: 1 }
  } else if (gesture === 'sweep-during-weight-shift') {
    const across = progress(time, 500, 460) - progress(time, 1400, 460)
    const elbow = { x: 0.39 + across * 0.04, y: 0.59, visibility: 1 }
    const angle = (across - 0.5) * 1.9
    pose[13] = elbow
    pose[15] = { x: elbow.x + Math.sin(angle) * 0.16, y: elbow.y - Math.cos(angle) * 0.21, visibility: 1 }
    const weight = 0.055 * (progress(time, 180, 320) - progress(time, 2100, 360))
    for (const index of [23, 24]) pose[index].x -= weight
    for (const index of [0, 11, 12, 13, 14, 15, 16]) pose[index].x -= weight * 0.45
  } else if (gesture === 'across-chest-jitter' || gesture === 'across-chest-occlusion') {
    const across = progress(time, 500, 520) - progress(time, 1500, 460)
    const jitter = progress(time, 850, 100) - progress(time, 990, 110)
    pose[13] = { x: 0.28 + across * 0.17, y: 0.52 - across * 0.035, visibility: 1 }
    pose[15] = { x: 0.22 + across * 0.50, y: 0.50 - across * 0.04, visibility: 1 }
    pose[16] = { x: 0.71 - jitter * 0.045, y: 0.49 + jitter * 0.012, visibility: 1 }
    if (gesture === 'across-chest-occlusion' && time >= 900 && time <= 1000) pose[16].visibility = 0.3
  } else if (gesture === 'raised-arm-sweep') {
    const raise = progress(time, 180, 280)
    const sweep = progress(time, 950, 360) - progress(time, 1440, 360)
    pose[13] = { x: 0.38, y: 0.39, visibility: 1 }
    pose[15] = { x: 0.40 - sweep * 0.19, y: 0.55 - raise * 0.25, visibility: 1 }
  } else if (gesture.startsWith('forearm-') || gesture.startsWith('wrist-')) {
    const slow = gesture === 'forearm-slow'
    const reach = progress(time, 500, slow ? 1250 : 340)
    const reverse = progress(time, 840, 360)
    const lower = progress(time, 1700, 400)
    const elbow = { x: 0.34, y: 0.5, visibility: 1 }
    const radius = 0.19
    let angle = 0
    let lift = 0
    if (gesture === 'forearm-reverse') angle = reach * 1.25 - reverse * 2.35
    else if (gesture === 'forearm-small') angle = reach * 0.13
    else if (gesture === 'forearm-lift') lift = (reach - lower) * 0.16
    else if (gesture.startsWith('forearm-')) angle = reach * 1.25

    const flick = gesture === 'wrist-flick-right' || gesture === 'wrist-flick-left'
    const wristTilt = gesture === 'wrist-pivot' || flick ? reach * 1.05 : 0
    const flickOffset = flick ? reach * 0.055 : 0
    const wrist = {
      x: elbow.x - Math.sin(angle) * radius * 0.75 - flickOffset,
      y: elbow.y + Math.cos(angle) * radius - lift,
      visibility: 1,
    }
    pose[13] = elbow
    pose[15] = wrist
    const handAngle = angle + wristTilt
    pose[19] = {
      x: wrist.x - Math.sin(handAngle) * 0.05,
      y: wrist.y + Math.cos(handAngle) * 0.067,
      visibility: 1,
    }
    if (gesture === 'forearm-left' || gesture === 'wrist-flick-left') return mirrorPose(pose)
  } else if (gesture === 'head-turn') {
    const turn = progress(time, 350, 450)
    const returnTurn = progress(time, 2200, 450)
    pose[0].x -= (turn - returnTurn) * 0.085
  } else if (gesture === 'body-sway') {
    const sway = Math.sin(progress(time, 350, 1800) * Math.PI * 2) * 0.11
    for (const index of [0, 11, 12, 13, 14, 15, 16]) pose[index].x -= sway
    for (const index of [23, 24]) pose[index].x -= sway * 0.64
    for (const index of [25, 26]) pose[index].x -= sway * 0.28
  } else if (gesture === 'subtle-body-sway') {
    const shift = (progress(time, 500, 420) - 2 * progress(time, 2650, 420)) * 0.035
    for (const index of [0, 11, 12]) pose[index].x -= shift
    for (const index of [13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) pose[index].visibility = 0
  } else if (gesture === 'vertical-body-drift') {
    const lift = progress(time, 500, 420) - progress(time, 1950, 420)
    lowerBody(lift * 0.075, lift * 0.022)
  } else if (gesture === 'vertical-arm-drift') {
    const lift = progress(time, 500, 420) - progress(time, 1950, 420)
    moveArm(-lift * 0.045, -lift * 0.23)
  } else if (gesture === 'speed-changing-swipe') {
    const quick = progress(time, 450, 180)
    const slow = progress(time, 590, 780)
    moveArm(-quick * 0.14 - slow * 0.15, 0)
  } else if (gesture === 'short-swipe' || gesture === 'short-swipe-left') {
    const reach = progress(time, 500, 280)
    const recoil = progress(time, 1050, 150)
    moveArm(-reach * 0.2 + recoil * 0.045, -Math.sin(reach * Math.PI) * 0.018)
    for (const index of [0, 11, 12, 13, 14, 15, 16]) pose[index].x -= (reach - recoil * 0.25) * 0.017
    if (gesture === 'short-swipe-left') return mirrorPose(pose)
  } else if (gesture === 'counter-swipe') {
    const reach = progress(time, 500, 280)
    const reverse = progress(time, 780, 350)
    moveArm(-reach * 0.2 + reverse * 0.35, -Math.sin(reach * Math.PI) * 0.015)
  } else if (gesture === 'vertical-lift' || gesture === 'vertical-cropped') {
    const lift = progress(time, 500, 300) - progress(time, 1500, 300)
    lowerBody(lift * 0.07)
    if (gesture === 'vertical-cropped') {
      for (const point of pose.slice(23)) point.visibility = 0
    }
  } else if (gesture === 'diagonal-lift') {
    const reach = progress(time, 500, 450)
    moveArm(-reach * 0.11, -reach * 0.24)
  } else if (gesture === 'vertical-during-trail') {
    moveArm(-progress(time, 500, 280) * 0.20, 0)
    lowerBody(progress(time, 850, 220) * 0.14)
  } else if (gesture === 'cross-body-diagonal' || gesture === 'cross-body-down') {
    const reach = progress(time, 500, 550)
    // Right wrist crosses the torso between the left knee and right shoulder.
    const across = gesture === 'cross-body-diagonal' ? reach : 1 - reach
    pose[16] = { x: 0.64 - across * 0.36, y: 0.7 - across * 0.34 - Math.sin(across * Math.PI) * 0.055, visibility: 1 }
    pose[14] = { x: 0.52 - across * 0.19, y: 0.52 - across * 0.07, visibility: 1 }
  } else {
    return pose.map((point, index) => ({
      ...point,
      x: point.x + 0.003 * Math.sin(time / 37 + index),
      y: point.y + 0.003 * Math.cos(time / 43 + index),
    }))
  }
  return pose
}
