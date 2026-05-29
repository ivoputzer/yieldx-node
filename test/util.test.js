import { strictEqual, rejects, deepStrictEqual } from 'node:assert'
import { test, retry, fuzz, run, createConsoleReporter } from '../index.js'
import { toLegacy } from '../compat/index.js'

if (import.meta.main) {
  if (process.env.NODE_TEST_WORKER_ID !== undefined) {
    await toLegacy(suite, await import('node:test'))
  } else {
    run(import.meta.filename, suite, 1, createConsoleReporter())
  }
}

export default async function * suite () {
  yield test`Yieldx Utilities`(function * () {
    yield test`retry() executes N times before throwing`(async () => {
      let attempts = 0

      const flakyTask = async () => {
        attempts++
        if (attempts < 3) throw new Error('Network failure')
        return 'Success'
      }

      // Should succeed on the 3rd try
      const wrappedTask = retry(3, flakyTask)
      const result = await wrappedTask({})

      strictEqual(result, 'Success')
      strictEqual(attempts, 3)
    })

    yield test`retry() captures and throws the final error if it never succeeds`(async () => {
      let attempts = 0

      const doomedTask = async () => {
        attempts++
        throw new Error(`Failure ${attempts}`)
      }

      const wrappedTask = retry(2, doomedTask)

      await rejects(
        async () => await wrappedTask({}),
        /Failure 2/ // Must throw the exact last error
      )
      strictEqual(attempts, 2)
    })

    yield test`fuzz() unrolls datasets into parallel tuples`(async () => {
      const dataset = [{ val: 1 }, { val: 2 }]

      const fuzzIterator = fuzz(
        dataset,
        (data) => `Test ${data.val}`,
        (data, ctx) => { ctx.saw = data.val },
        { timeout: 10 }
      )

      const unrolled = Array.from(fuzzIterator)

      strictEqual(unrolled.length, 2)

      // Check first tuple
      strictEqual(unrolled[0][0], 'Test 1')
      deepStrictEqual(unrolled[0][2], { timeout: 10 })

      // Ensure the generated function correctly passes context and data
      const dummyCtx = {}
      await unrolled[0][1](dummyCtx)
      strictEqual(dummyCtx.saw, 1)
    })
  })
}
