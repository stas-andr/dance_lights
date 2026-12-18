import assert from 'node:assert/strict'
import { it } from 'node:test'
import { PointingPractice, pointingLessons, pointingTutorials, pointingPracticeFrames } from '../src/pointing-practice.ts'

it('shows a visible response and teaches two successful repetitions for each pointing lesson', () => {
  for (const lesson of pointingLessons) {
    const frames = pointingPracticeFrames(lesson)
    const practice = new PointingPractice(lesson)
    assert(frames.some(frame => frame.lights.some(level => level > 0.5)), lesson.goal)
    for (const expected of [1, 2]) {
      for (const { aim, colorChanged, patternChanged } of frames) {
        practice.advance(aim, colorChanged, patternChanged)
      }
      assert.equal(practice.repetitions, expected, lesson.goal)
    }
    assert(practice.complete, lesson.goal)
  }
})

it('widens the example garland and shows the clap in a new color', () => {
  const span = pointingPracticeFrames(pointingLessons[1])
  const litCounts = span.map(frame => frame.lights.filter(level => level > 0.8).length).filter(Boolean)
  assert(Math.max(...litCounts) - Math.min(...litCounts) >= 8)
  const clap = pointingPracticeFrames(pointingLessons[2])
  const changed = clap.findIndex(frame => frame.colorChanged)
  const contacts = clap.flatMap((frame, i) => frame.clap ? [i] : [])
  assert.equal(contacts.length, 2)
  assert.equal(changed, contacts[1])
  assert.equal(clap.filter(frame => frame.colorChanged).length, 1)
  assert.notEqual(clap[changed].hue, clap[0].hue)
  assert(clap.slice(changed).some(frame => frame.lights.some(level => level > 0.8)))
})

it('previews the chosen effect and starts the clap cycle at the selected color', () => {
  const ripple = pointingPracticeFrames(pointingLessons[0], 'ripple', 3)
  const steady = pointingPracticeFrames(pointingLessons[0], 'steady', 3)
  assert.ok(ripple.every(frame => frame.palette === 3))
  assert.ok(ripple.some((frame, i) => frame.lights.some((v, j) => v !== steady[i].lights[j])))
  const clap = pointingPracticeFrames(pointingLessons[2], 'steady', 5)
  assert.equal(clap[0].palette, 5)
  assert.equal(clap.find(frame => frame.colorChanged)?.palette, 0)
})

it('shows one overhead effect change without changing color', () => {
  const frames = pointingPracticeFrames(pointingLessons[3])
  const changes = frames.filter(frame => frame.patternChanged)
  assert.equal(changes.length, 1)
  const { pose, pattern } = changes[0]
  assert.equal(pattern, 'span')
  assert(Math.max(pose[15].y, pose[16].y) < pose[0].y)
  assert(frames.every(frame => !frame.colorChanged))
})

it('teaches only one-hand aiming and two-hand stretching', () => {
  assert.deepEqual(pointingTutorials, { steady: pointingLessons[0], span: pointingLessons[1] })
  assert.equal(pointingTutorials.steady.goal, 'aim')
  assert.equal(pointingTutorials.span.goal, 'span')
  for (const [mode, lesson] of Object.entries(pointingTutorials)) assert.equal(lesson.pattern, mode)
})

it('shows a single mode switch for the overhead clap in every starting mode', () => {
  for (const [pattern, dancing, expected] of [
    ['steady', false, 'span'], ['span', false, 'span'], ['steady', true, 'steady'],
  ] as const) {
    const frames = pointingPracticeFrames(pointingLessons[3], pattern, 0, dancing)
    const changes = frames.filter(frame => frame.patternChanged)
    assert.equal(changes.length, 1)
    assert.equal(changes[0].pattern, expected)
    assert.ok(frames.every(frame => !frame.colorChanged))
  }
})
