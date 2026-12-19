import { bulbCounts, setLedCount, treeLayout, mapLedIndex } from '../src/lighting.ts'
import { it } from 'node:test'
import assert from 'node:assert/strict'
import { pointingLessons, pointingPracticeFrames } from '../src/pointing-practice.ts'
import { makeShowcase, demoPointingFrames } from '../src/showcase.ts'
import { fitted, handTargets } from '../src/magic.ts'

it('loops three modes with real clap, wave and hip triggers', () => {
  const show = makeShowcase()
  const frames = Array.from({length:show.duration / 50}, (_,i) => show(i*50).current)
  assert.equal(show(show.duration).current, show(0).current)
  assert.ok(frames.some(f => 'motion' in f && f.motion.clap))
  assert.ok(frames.some(f => 'motion' in f && f.motion.wave))
  assert.ok(frames.some(f => 'hipLights' in f && f.hipLights.pulses.length))
  for (const f of frames) {
    if (!('aim' in f) || !f.aim.centers.length) continue
    const targets = handTargets(f.pose, f.pattern).map(t=>t.target).sort((a,b)=>a-b)
    // Both hands can aim at the same LED between claps.
    assert.deepEqual(f.pattern === 'span' ? targets : [...new Set(targets)], f.aim.centers)
  }
})

it('anchors the avatar to the snow and centers the camera', () => {
  const area = {x:10,y:15,width:400,height:500} as DOMRect
  assert.equal(fitted(area,4/3,true).y,215)
  assert.equal(fitted(area,4/3,false).y,115)
})

it('connects a mirrored camera arm to its corresponding avatar wrist', () => {
  const show = makeShowcase()
  const f = show(show.seek(0, 1) + 1400).current
  assert.ok('aim' in f)
  const points = [...f.pose]
  for (const i of [11,13,15]) [points[i], points[i+1]] = [points[i+1], points[i]]
  assert.deepEqual(handTargets(points, f.pattern, true).sort((a, b) => a.i - b.i), handTargets(f.pose, f.pattern))
})

it('moves directly between demo modes and wraps in both directions', () => {
  const show = makeShowcase()
  const clips = [show(0)]
  while (clips.length < 30) {
    const prev = clips[clips.length - 1]
    const next = show(show.seek(prev.index, 1))
    assert.equal(show(show.seek(next.index, -1)).index, prev.index)
    if (!next.index) break
    clips.push(next)
  }
  assert.equal(show(0).title, 'Make an arm wave')
  assert.deepEqual(clips.map(c => c.effect), ['dance', 'steady', 'span', ...Array(5).fill('dance')])
  assert.ok(clips.every(c => c.frames.every(f => !('patternChanged' in f && f.patternChanged))))
  for (const [effect, count] of [['steady', 1], ['span', 1], ['dance', 5]] as const) {
    const group = clips.filter(c => c.effect === effect && c.index !== 0)
    assert.deepEqual(group.map(c => c.step), Array.from({ length: count }, (_, i) => i))
    assert(group.every(c => c.total === count))
  }
  const dances = clips.filter(c => c.total === 5)
  const signals = ['wave', 'clap', 'sweepVelocity', 'raisedHand', 'hipStep'] as const
  signals.forEach((signal, i) => assert(dances[i].frames.some(f => 'motion' in f && f.motion[signal]), signal))
  assert.notEqual(dances[1].frames[0].palette, dances[1].frames.at(-1)?.palette)
  assert.equal(show(15000, true).current, show(0, true).current)
  assert.equal(new Set(Array.from({ length: 5 }, (_, i) => show(i * 3000, true).title)).size, 5)
})

it('keeps both garlands and pointing frames aligned for every preset', () => {
  try {
    assert.deepEqual(bulbCounts, [19, 25, 50, 100, 150])
    for (const count of bulbCounts) {
      setLedCount(count)
      const tree = treeLayout(count, 640, 480)
      assert.equal(tree.length, count)
      assert.equal(tree.filter(p => p.start).length, 3)
      assert(tree.every(p => p.x > 0 && p.x < 640 && p.y > 0 && p.y < 480))
      assert.equal(mapLedIndex(0, 'right'), count - 1)
      const show = makeShowcase()
      const one = pointingPracticeFrames(pointingLessons[0])[37]
      assert('lights' in one && one.lights.length === count && one.aim.centers.length === 1)
      const two = show(show.seek(0, 1) + 1400).current
      assert('lights' in two && two.aim.centers.length === 2)
      const span = show(show.seek(0, 2) + 1400).current
      assert('lights' in span && span.lights.filter(v => v > 0.5).length > count / 2)
      const single = pointingPracticeFrames(pointingLessons[0], 'span')[37]
      assert('lights' in single && single.aim.singleHand && Math.max(single.lights[0], single.lights[count - 1]) > 0.5)
    }
  } finally {
    setLedCount(19)
  }
})

it('wraps arrows inside the selected demo mode and labels every example', async () => {
  const { demoChapter } = await import('../src/showcase.ts')
  for (const [mode, count] of [['steady',1],['span',1],['dance',5]] as const) {
    const chapters = Array.from({ length: count }, (_, i) => demoChapter(mode, i))
    assert.equal(new Set(chapters.map(c => c.caption)).size, count)
    assert.deepEqual(demoChapter(mode, -1), chapters[count - 1])
    assert.deepEqual(demoChapter(mode, count), chapters[0])
  }
})

it('moves two distinct groups of three lights in the pointer demo', () => {
  const frames = demoPointingFrames('steady', 5)
  const targets = frames.filter(f => f.aim.centers.length === 2)
  assert(targets.length > 40)
  for (const side of [0, 1]) assert(new Set(targets.map(f => f.aim.centers[side])).size >= 4)
  assert.equal(frames[35].lights.filter(level => level > .5).length, 6)
})

it('keeps one overhead contact in the lesson between raising and lowering both wrists', () => {
  for (const mode of ['dance', 'steady', 'span'] as const) {
    const frames = pointingPracticeFrames(pointingLessons[3], mode === 'span' ? 'span' : 'steady', 5, mode === 'dance')
    const contact = frames.findIndex(frame => frame.patternChanged)
    assert.equal(frames.filter(frame => frame.patternChanged).length, 1)
    for (const wrist of [15, 16]) {
      assert(frames[0].pose[wrist].y > frames[0].pose[0].y)
      assert(frames[contact].pose[wrist].y < frames[contact].pose[0].y)
      assert(frames.at(-1)!.pose[wrist].y > frames.at(-1)!.pose[0].y)
    }
  }
})

it('centers the demo torso across mode changes without suppressing hip movements', () => {
  const show = makeShowcase()
  let hipMoved = false
  for (let time = 0; time < show.duration; time += 50) {
    const { pose } = show(time).current
    assert.equal((pose[11].x + pose[12].x) / 2, 0.5)
    const hips = (pose[23].x + pose[24].x) / 2
    if ('aim' in show(time).current) {
      assert.equal(hips, 0.5)
      assert.equal(pose[0].x, 0.5)
    }
    if (Math.abs(hips - 0.5) > 0.01) hipMoved = true
  }
  assert.ok(hipMoved)
})
