import { describe, it } from 'node:test'
import { ok } from 'node:assert'
import { setTimeout } from 'node:timers/promises'

async function * liveStream () {
  for (let i = 0; i < 1000; i++) {
    await setTimeout(1)
    yield { id: i, valid: true }
  }
}

// FATAL FLAW: Legacy ASTs force us to buffer the entire stream
// into an array before we can even declare the test suite!
const buffer = []
for await (const msg of liveStream()) buffer.push(msg)

describe('Live Stream Evaluator', () => {
  for (const msg of buffer) {
    it(`Event ${msg.id}`, () => ok(msg.valid))
  }
})
