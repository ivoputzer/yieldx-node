import { strictEqual } from 'node:assert'
import { test, wrap } from '../index.js'

export default async function * () {
  yield test`Massive yieldx Stress Test`(async function * () {
    for (let i = 0; i < 50; i++) {
      yield test`Suite ${i}`(async function * () {
        // This is a lazy stream. It yields exactly 1 test at a time.
        const testStream = (function * () {
          for (let j = 0; j < 1000; j++) {
            yield test`Test ${j}`(async (ctx) => {
              await Promise.resolve() // Tick microtask queue
              strictEqual(ctx.val, 42)
            })
          }
        }())

        // Wrap the stream dynamically with state
        yield * wrap(testStream, async () => ({ val: 42 })
        )
      })
    }
  })
}
