import test from 'node:test'
import assert from 'node:assert/strict'
import { garlandLayout } from '../src/garland.ts'

for (const [w, h] of [[1280, 720], [1080, 1350], [720, 1280]]) {
  test(`garland anchors align at ${w} × ${h}`, () => {
    const wire = garlandLayout(w, h)
    assert.equal(wire.chimney, w === 1280)
    assert.equal(wire.y(0), wire.y(1))
    assert.equal(wire.y(.25), wire.y(.75))
    assert.equal(wire.x(0), 9 * wire.base)
    if (wire.chimney) {
      assert.equal(wire.x(1), wire.originX + 1012 * wire.unit)
      assert.equal(wire.y(1), wire.top + 217 * wire.unit)
    } else {
      assert.equal(wire.x(1), w - wire.x(0))
    }
    assert.ok(wire.x(wire.inset) > wire.x(0) + 16)
    assert.ok(wire.y(.5) > (wire.y(0) + wire.y(1)) / 2)
  })
}
