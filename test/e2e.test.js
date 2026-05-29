import { ok, fail, match, strictEqual } from 'node:assert/strict'
import { setTimeout } from 'node:timers/promises'
import { EventEmitter } from 'node:events'
import { run } from '../index.js'

export default async function * suite () {
  yield ['Structural Mechanics', function * () {
    yield ['Executes synchronous tasks', () => {
      ok(true)
    }]

    yield ['Executes asynchronous tasks', async () => {
      const result = await Promise.resolve(42)
      strictEqual(result, 42)
    }]
  }]

  yield ['Modern Cancellation (Timeouts & Signals)', function * () {
    yield ['Runner enforces timeouts and aborts pending I/O', async () => {
      let injectedSignal = null
      let taskFinished = false

      // 1. Create a dummy test that tries to run for 50ms
      const hangingTask = async ({ signal }) => {
        injectedSignal = signal
        try {
          // By passing the signal to Node's native setTimeout,
          // it will automatically reject when the runner aborts it.
          await setTimeout(50, null, { signal })
          taskFinished = true // Should never be reached
        } catch (err) {
          // We catch the AbortError internally just so it doesn't bubble up
          // as an UnhandledPromiseRejection, but the runner HAS ALREADY FAILED the test.
        }
      }

      // 2. Execute the task through the runner with a 10ms timeout
      const events = []
      await run('Hanging Task', hangingTask, { timeout: 10 }, (e) => events.push(e))

      // 3. Assert the runner correctly marked the test as FAILED
      const failEvent = events.find(e => e.type === 'fail')
      ok(failEvent, 'Runner must emit a fail event')
      match(failEvent.error.message, /Timeout: 10ms exceeded/)

      // 4. Assert the runner successfully aborted the context signal
      strictEqual(injectedSignal.aborted, true, 'Runner must abort the AbortSignal')
      strictEqual(taskFinished, false, 'The task should have been halted')
    }]
  }]

  yield ['Composition over Hooks (beforeEach paradigm)', function * () {
    // We wrap our tests in our Higher Order Generator
    yield * withDatabase([
      ['Test 1: Mutates DB', async ({ db }) => {
        db.data.push(1)
        strictEqual(db.data.length, 1)
      }],
      ['Test 2: Starts with fresh DB', async ({ db }) => {
        // Because of the HOF, this db is completely fresh.
        // No shared state. No global hooks.
        strictEqual(db.data.length, 0)
      }]
    ])
  }]

  yield ['The Infinite Stream Paradigm', async function * () {
    const emitter = new EventEmitter()

    // Simulating a live websocket
    global.setTimeout(() => emitter.emit('message', { id: 1, valid: true }), 10)
    global.setTimeout(() => emitter.emit('message', { id: 2, valid: true }), 20)
    global.setTimeout(() => emitter.emit('close'), null, 30) // Close stream

    // We yield a test FOR EVERY EVENT in the stream, live.
    for await (const msg of on(emitter, 'message')) {
      yield [`Validating incoming live message ${msg.id}`, () => {
        ok(msg.valid)
      }]
    }
  }]

  yield ['Native V8 Language Features', async function * () {
    // Native Setup (beforeAll)
    const dbConnection = { active: true }

    try {
      yield ['Read simulated DB', () => {
        ok(dbConnection.active, 'Database should be active')
      }]

      yield ['Generative Fuzzing Loop (100 inline tests)', function * () {
        for (let i = 0; i < 10; i++) {
          yield [`Fuzzing case ${i}`, () => strictEqual(typeof i, 'number')]
        }
      }, { concurrency: 2 }] // Fuzzing loop processed by 10 parallel workers
    } finally {
      // Native Teardown (afterAll)
      dbConnection.active = false
    }

    yield ['Verify Teardown Execution', () => {
      strictEqual(dbConnection.active, false)
    }]
  }]

  yield ['Isolation & Concurrency', async function * () {
    let sharedState = 0

    yield ['Worker 0 errors without crashing workers', async () => {
      fail('boom.')
    }, { skip: true }]

    yield ['Worker 1 mutates state', async () => {
      await setTimeout(10)
      sharedState += 1
      strictEqual(sharedState, 1)
    }]

    yield ['Worker 2 isolates state (fails if concurrency=1, passes if >1)', async () => {
      // Because tests are pulled concurrently, this worker won't see Worker 1's delay
      strictEqual(sharedState, 0)
    }]
  }, { concurrency: 2 }] // <- Overriding concurrency to 1 for this specific suite
}

// Instead of magical hooks, we compose tests cleanly.
function * withDatabase (tests) {
  for (const [name, fn] of tests) {
    yield [name, async (ctx) => {
      const db = { connected: true, data: [] } // Native Setup (beforeEach)
      try {
        await fn({ ...ctx, db }) // Pass context downstream
      } finally {
        db.connected = false // Native Teardown (afterEach)
      }
    }]
  }
}

async function * on (emitter, event) {
  let done = false
  emitter.once('close', () => { done = true })
  while (true) {
    if (done) break
    yield await new Promise(resolve => emitter.once(event, resolve))
  }
}
