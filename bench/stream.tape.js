import test from 'node:test'
import { ok } from 'node:assert'
import { setTimeout } from 'node:timers/promises'

async function * liveStream () {
  for (let i = 0; i < 1000; i++) {
    await setTimeout(1)
    yield { id: i, valid: true }
  }
}

// Like BDD, tape-style still forces us to buffer the entire stream
// before we can cleanly declare the subtest tree blocks.
const buffer = []
for await (const msg of liveStream()) {
  buffer.push(msg)
}

test('Live Stream Evaluator', async (t) => {
  for (const msg of buffer) {
    await t.test(`Event ${msg.id}`, () => ok(msg.valid))
  }
})
