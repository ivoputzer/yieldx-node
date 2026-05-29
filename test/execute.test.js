import { strictEqual, ok, rejects } from 'node:assert'
import { execute } from '../index.js'

export default async function * suite () {
  yield ['.execute(fn, context, timeout, controller[, globalThis])', function * () {
    yield ['Resolves synchronous functions immediately', async () => {
      let state = 0
      await execute(() => { state = 1 })
      strictEqual(state, 1)
    }]

    yield ['Resolves native Promises gracefully', async () => {
      // If it hangs, the test itself will fail. Returning undefined is expected.
      const result = await execute(async () => 'success')
      strictEqual(result, undefined, 'Execute currently resolves with void on finish')
    }]

    yield ['Handles falsy or missing functions gracefully', async () => {
      await execute(null)
      ok(true, 'Should resolve immediately if fn is null')
    }]

    yield ['Passes the context object to the function', async () => {
      const context = { value: 'test-context' }
      let receivedContext = null

      await execute((ctx) => {
        receivedContext = ctx
      }, context)

      strictEqual(receivedContext, context)
    }]

    yield ['Catches synchronous throws and rejects', async () => {
      const expectedError = new Error('Sync Throw')
      await rejects(
        execute(() => { throw expectedError }),
        (err) => err === expectedError
      )
    }]

    yield ['Catches promise rejections and rejects', async () => {
      const expectedError = new Error('Promise Reject')
      await rejects(
        execute(async () => { throw expectedError }),
        (err) => err === expectedError
      )
    }]

    yield ['Triggers AbortController and rejects on timeout', async () => {
      let aborted = false
      let abortReason = null

      const ac = {
        abort: (reason) => {
          aborted = true
          abortReason = reason
        }
      }

      // Dependency injection to fire the timeout immediately
      const mockSetTimeout = (cb) => {
        cb()
        return 123
      }

      await rejects(
        execute(
          () => new Promise(() => {}), // Hanging promise
          {},
          50,
          ac,
          { setTimeout: mockSetTimeout, clearTimeout: () => {} }
        ),
        /Timeout: 50ms exceeded/
      )

      strictEqual(aborted, true, 'Must trigger the abort controller')
      strictEqual(abortReason.message, 'Timeout: 50ms exceeded', 'Must pass the error to the controller')
    }]

    yield ['Works when timeout is set but AbortController is omitted', async () => {
      const mockSetTimeout = (cb) => { cb(); return 123 }

      await rejects(
        execute(
          () => new Promise(() => {}),
          {},
          50,
          undefined,
          { setTimeout: mockSetTimeout, clearTimeout: () => {} }
        ),
        /Timeout: 50ms exceeded/
      )
    }]

    yield ['Clears the timeout if the function resolves before the timeout', async () => {
      let clearedTimerId = null

      const mockSetTimeout = () => 999 // Return dummy timer ID
      const mockClearTimeout = (id) => { clearedTimerId = id }

      await execute(
        () => {}, // Sync function resolves instantly
        {},
        50,
        undefined,
        { setTimeout: mockSetTimeout, clearTimeout: mockClearTimeout }
      )

      strictEqual(clearedTimerId, 999, 'Must clear the timer using the exact ID returned by setTimeout')
    }]
  }]
}
