import { ok, strictEqual } from 'node:assert'
import { setTimeout } from 'node:timers/promises'
import { run, createConsoleReporter, test } from '../index.js'
import { toLegacy } from '../compat/index.js'

if (import.meta.main) {
  if (process.env.NODE_TEST_WORKER_ID !== undefined) {
    await toLegacy(suite, await import('node:test'))
  } else {
    run(import.meta.filename, suite, 1, createConsoleReporter())
  }
}

export default async function * suite () {
  yield test`Visual Interleaving (Chaos Monkey)`(function * () {
    // Generates a test factory with randomized delays to force out-of-order resolution
    const createSuite = (name) => {
      return function * () {
        for (let i = 0; i < 4; i++) {
          yield [`Task ${name}-${i}`, async () => {
            const delay = Math.floor(Math.random() * 40) + 10 // 10ms to 50ms
            await setTimeout(delay)
          }]
        }
      }
    }

    // These sibling suites will run in parallel, triggering interleaved events
    yield ['Suite Alpha', createSuite('Alpha')]
    yield ['Suite Beta', createSuite('Beta')]
    yield ['Suite Gamma', createSuite('Gamma')]
  }, { concurrency: 6 }) // Leverage multiple concurrent workers within this block

  yield test`Mathematical Concurrency Proof`(async () => {
    const start = performance.now()

    const probeSuite = function * () {
      for (let i = 0; i < 5; i++) {
        yield [`Probe Task ${i}`, async () => {
          await setTimeout(50)
        }]
      }
    }

    const events = []
    const collect = (event) => events.push(event)

    // Run an isolated sub-suite with a concurrency level of 5
    await run('Probe Runner', probeSuite, { concurrency: 5 }, collect)

    const duration = performance.now() - start
    const passes = events.filter(e => e.type === 'pass')

    // 5 tasks of 50ms run serially would take >= 250ms.
    // Concurrently, they should complete in slightly over 50ms.
    strictEqual(passes.length, 5, 'All 5 concurrent tasks must execute.')
    ok(duration < 150, `Execution took ${duration.toFixed(2)}ms. Expected < 150ms for concurrent processing.`)
  })
}
