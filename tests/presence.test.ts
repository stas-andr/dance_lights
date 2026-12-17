import assert from 'node:assert/strict'
import { it } from 'node:test'
import { CameraPresence } from '../src/presence.ts'
import { demoPose } from '../src/demo.ts'

it('waits for both shoulders and ignores a single false detection at camera startup', () => {
  const gate = new CameraPresence()
  const pose = demoPose(0)
  for (let t = 0; t < 3000; t += 50) assert.equal(gate.update([], t), 'waiting')
  assert.equal(gate.update(pose, 3000), 'waiting')
  pose[11].visibility = 0.2
  assert.equal(gate.update(pose, 3050), 'waiting')
  pose[11].visibility = 1
  pose[11].x = -0.1
  assert.equal(gate.update(pose, 3100), 'waiting')
  assert.equal(gate.update(demoPose(0), 3150), 'waiting')
  assert.equal(gate.update(demoPose(0), 3200), 'track')
})

it('holds a missed frame, pauses after exit and confirms re-entry or restart', () => {
  const gate = new CameraPresence()
  const pose = demoPose(0)
  const results = [pose, pose, [], pose, [], [], [], [], [], [], pose, pose]
    .map((p, i) => gate.update(p, i * 50))
  assert.deepEqual(results, ['waiting','track','hold','track','hold','hold','hold','hold','hold','waiting','waiting','track'])
  gate.reset()
  assert.equal(gate.update(pose, 600), 'waiting')
  assert.equal(gate.update(pose, 1000), 'waiting')
})

it('does not combine movements across an absence or lose completed reps', async () => {
  const { PointingPractice, pointingLessons } = await import('../src/pointing-practice.ts')
  const lesson = new PointingPractice(pointingLessons[0])
  const aim = (x: number) => lesson.advance({ centers: [x], singleHand: 'left' }, false, false)
  aim(2)
  aim(9)
  assert.equal(lesson.repetitions, 1)
  lesson.pause()
  aim(2)
  lesson.pause()
  aim(9)
  assert.equal(lesson.repetitions, 1)
  aim(15)
  assert.equal(lesson.repetitions, 2)
})

it('requires an elbow and wrist on the same arm and updates the hint while waiting', () => {
  const gate = new CameraPresence()
  const points = demoPose(0)
  points[15].x = 1.01
  points[14].visibility = .2
  assert.equal(gate.update(points, 0), 'waiting')
  assert.match(gate.hint, /one arm/)
  points[11].visibility = .1
  assert.equal(gate.update(points, 50), 'waiting')
  assert.match(gate.hint, /shoulders/)
  points[11].visibility = points[14].visibility = 1
  assert.equal(gate.update(points, 100), 'waiting')
  assert.equal(gate.update(points, 150), 'track')
  assert.equal(gate.hint, '')
})

it('pauses two-hand lessons on sustained loss, and recovers after two complete frames', () => {
  const gate = new CameraPresence()
  const points = demoPose(0)
  gate.update(points, 0, 'two-arms')
  gate.update(points, 50, 'two-arms')
  points[16].y = 1.1
  assert.equal(gate.update(points, 150, 'two-arms'), 'hold')
  assert.equal(gate.update(points, 350, 'two-arms'), 'waiting')
  assert.equal(gate.active, false)
  assert.match(gate.hint, /right/)
  points[16].y = .45
  assert.equal(gate.update(points, 400, 'two-arms'), 'waiting')
  assert.equal(gate.update(points, 450, 'two-arms'), 'track')
  assert.equal(gate.active, true)
})

it('only needs shoulders and both hips for the hip lesson', () => {
  const points = demoPose(0)
  const gate = new CameraPresence()
  points[15].visibility = points[16].visibility = 0
  points[23].y = 1.2
  assert.equal(gate.update(points, 0, 'hips'), 'waiting')
  assert.match(gate.hint, /hips/)
  points[23].y = .6
  gate.update(points, 50, 'hips')
  assert.equal(gate.update(points, 100, 'hips'), 'track')
})
