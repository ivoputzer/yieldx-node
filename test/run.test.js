import { strictEqual, ok, match, deepStrictEqual } from 'node:assert'
import { run, createConsoleReporter } from '../index.js'
import { toLegacy } from '../compat/index.js'

if (import.meta.main) {
  if (process.env.NODE_TEST_WORKER_ID !== undefined) {
    await toLegacy(suite, await import('node:test'))
  } else {
    run(import.meta.filename, suite, 1, createConsoleReporter())
  }
}

// Minimal event capturer to spy on the engine's internal state
const createCapturer = () => {
  const events = []
  return [events, (event) => events.push(event)]
}

export default async function * suite () {
  yield ['.run(label, fn, concurrency)', function * () {
    yield ['Emits pass/fail events for single tasks', async () => {
      const [events, emit] = createCapturer()

      await run('passing', async () => { /* success */ }, {}, emit)
      await run('failing', async () => { throw new Error('boom') }, {}, emit)

      strictEqual(events.length, 2)

      strictEqual(events[0].type, 'pass')
      strictEqual(events[0].label, 'passing')
      ok(typeof events[0].duration === 'number')

      strictEqual(events[1].type, 'fail')
      strictEqual(events[1].label, 'failing')
      strictEqual(events[1].error.message, 'boom')
    }]

    yield ['Recursively unwraps generators and increments depth', async () => {
      const [events, emit] = createCapturer()

      async function * NestedSuite () {
        yield ['Inner Task', () => {}]
      }

      await run('Root Suite', NestedSuite, {}, emit, [])

      strictEqual(events.length, 2)
      deepStrictEqual(events[0], { type: 'suite', label: 'Root Suite', path: [] })

      // The inner task must capture the inherited execution path
      strictEqual(events[1].type, 'pass')
      strictEqual(events[1].label, 'Inner Task')
      deepStrictEqual(events[1].path, ['Root Suite'])
    }]

    yield ['Executes tasks concurrently when requested', async () => {
      const [events, emit] = createCapturer()

      let running = 0
      let maxRunning = 0

      async function * ConcurrentSuite () {
        // We yield two tasks that each take 20ms
        yield ['Task A', async () => {
          running++
          maxRunning = Math.max(maxRunning, running)
          await new Promise(resolve => setTimeout(resolve, 20))
          running--
        }]
        yield ['Task B', async () => {
          running++
          maxRunning = Math.max(maxRunning, running)
          await new Promise(resolve => setTimeout(resolve, 20))
          running--
        }]
      }

      // Ignite the suite with concurrency = 2
      await run('Concurrency Test', ConcurrentSuite, { concurrency: 2 }, emit)

      // If concurrency works, both tasks will increment `running` before either decrements.
      strictEqual(maxRunning, 2, 'Engine did not pull tests concurrently')
      strictEqual(events.filter(e => e.type === 'pass').length, 2)
    }]

    yield ['Injects AbortSignal and cascades timeouts properly', async () => {
      const [events, emit] = createCapturer()
      let injectedSignal = null

      const hangingTask = async ({ signal }) => {
        injectedSignal = signal
        // A modern async operation hooking into the signal natively
        await new Promise((resolve, reject) => {
          if (signal.aborted) return reject(signal.reason)
          signal.addEventListener('abort', () => reject(signal.reason))
          setTimeout(resolve, 100) // Takes longer than the 10ms timeout
        })
      }

      // Run with a 10ms timeout
      await run('Timeout Task', hangingTask, { timeout: 10 }, emit)

      // 1. Verify the engine aborted the signal
      strictEqual(injectedSignal.aborted, true, 'Engine failed to abort the signal')

      // 2. Verify the engine captured the cascaded failure
      strictEqual(events[0].type, 'fail')
      match(events[0].error.message, /Timeout: 10ms exceeded/)
    }]

    yield ['Overrides options dynamically per-yield', async () => {
      const [events, emit] = createCapturer()

      async function * DynamicSuite () {
        // Inherits default concurrency, but overrides timeout to 50ms
        yield ['Custom Timeout', async ({ signal }) => {
          // We'll sleep for 20ms. If the default 5ms timeout applied, it would fail.
          await new Promise(resolve => setTimeout(resolve, 20))
        }, { timeout: 50 }]
      }

      // Root suite configures a 5ms timeout
      await run('Dynamic Suite', DynamicSuite, { timeout: 5 }, emit)

      // Because the child overrode the timeout to 50ms, it should pass!
      strictEqual(events[1].type, 'pass')
    }]
  }]
}
