import { ok } from 'node:assert'
import { setTimeout } from 'node:timers/promises'

// A mock live websocket / SSE connection
async function * liveStream () {
  for (let i = 0; i < 1000; i++) {
    await setTimeout(1) // Emits 1 event per millisecond
    yield { id: i, valid: true }
  }
}

export default async function * () {
  yield ['Live Stream Evaluator', async function * () {
    // Tests are pulled off the stream in real time. 0 memory buffered.
    for await (const msg of liveStream()) {
      yield [`Event ${msg.id}`, () => ok(msg.valid)]
    }
  }]
}
