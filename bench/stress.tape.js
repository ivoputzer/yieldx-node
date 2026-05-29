import test from 'node:test'
import { strictEqual } from 'node:assert'

test('Massive Tape Stress Test', async (t) => {
  for (let i = 0; i < 50; i++) {
    // Nest the suite subtest
    await t.test(`Suite ${i}`, async (st) => {
      let state

      // Local hook registered specifically on the Suite context
      st.beforeEach(() => {
        state = { val: 42 }
      })

      // Generates 1,000 subtests sequentially per suite
      for (let j = 0; j < 1000; j++) {
        await st.test(`Test ${j}`, async () => {
          await Promise.resolve() // Tick microtask queue
          strictEqual(state.val, 42)
        })
      }
    })
  }
})
