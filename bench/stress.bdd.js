import { describe, it, beforeEach } from 'node:test'
import { strictEqual } from 'node:assert'

describe('Massive BDD Stress Test', () => {
  for (let i = 0; i < 50; i++) {
    describe(`Suite ${i}`, () => {

      let state
      beforeEach(() => {
        state = { val: 42 }
      })

      // node:test eagerly loads all 50,000 of these closures into memory
      // before execution even begins.
      for (let j = 0; j < 1000; j++) {
        it(`Test ${j}`, async () => {
          await Promise.resolve() // Tick microtask queue
          strictEqual(state.val, 42)
        })
      }

    })
  }
})
