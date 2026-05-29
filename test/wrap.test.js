import { strictEqual, ok, rejects } from 'node:assert'
import { wrap, run, createConsoleReporter } from '../index.js'
import { toLegacy } from '../compat/index.js'

if (import.meta.main) {
  if (process.env.NODE_TEST_WORKER_ID !== undefined) {
    await toLegacy(suite, await import('node:test'))
  } else {
    run(import.meta.filename, suite, 1, createConsoleReporter())
  }
}

export default async function * suite () {
  yield ['.wrap(tests, before, after)', function * () {
    yield ['Injects and merges state downstream', async ({ signal }) => {
      const tests = [
        ['dummy', async (ctx) => {
          // Assert that engine context (signal) and injected context (db) are merged
          ok(ctx.signal, 'Must inherit base context from the engine')
          strictEqual(ctx.db, 'connected', 'Must receive injected state')
        }]
      ]

      const before = async () => ({ db: 'connected' })
      const wrappedIterator = wrap(tests, before)

      const [[, fn]] = Array.from(wrappedIterator) // Pull the wrapped test
      await fn({ signal }) // Simulate engine invocation
    }, { timeout: 10 }]

    yield ['Guarantees teardown execution even on failure', async () => {
      let teardownCalled = false
      let teardownContext = null

      const tests = [
        ['failing test', async () => {
          throw new Error('Simulated failure')
        }]
      ]

      const before = async () => ({ value: 42 })
      const after = async (ctx) => {
        teardownCalled = true
        teardownContext = ctx
      }

      const wrappedIterator = wrap(tests, before, after)
      const [[, fn]] = Array.from(wrappedIterator)

      // The wrapped function should throw, but the finally block MUST execute
      await rejects(async () => {
        await fn({})
      }, /Simulated failure/)

      strictEqual(teardownCalled, true, 'Teardown must execute despite failure')
      strictEqual(teardownContext.value, 42, 'Teardown must receive the injected state')
    }]

    yield ['Preserves test-specific options downstream', async () => {
      const tests = [
        ['test 1', async () => {}, { timeout: 100 }],
        ['test 2', async () => {}] // No options provided
      ]

      const iterator = wrap(tests)

      const firstYield = iterator.next().value
      strictEqual(firstYield[2].timeout, 100, 'Must preserve custom options')

      const secondYield = iterator.next().value
      strictEqual(secondYield[2], undefined, 'Must preserve undefined options')
    }]

    yield ['Executes setup, test, and teardown in the exact correct order', async () => {
      const sequence = []

      const tests = [
        ['order test', async () => {
          sequence.push('test')
        }]
      ]

      const wrappedIterator = wrap(
        tests,
        async () => { sequence.push('before'); return {} },
        async () => { sequence.push('after') }
      )

      const [[, fn]] = Array.from(wrappedIterator)
      await fn({})

      strictEqual(sequence.join(' -> '), 'before -> test -> after')
    }]
  }]
}
