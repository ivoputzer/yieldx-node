import { ok, fail, strictEqual } from 'node:assert'
import { setTimeout } from 'node:timers/promises'
import { EventEmitter } from 'node:events'
import { run, consoleReporter} from './index.js'

run('YieldX Engine Validation', TestSuite, 1, consoleReporter)

async function* TestSuite() {
  yield ['Structural Mechanics', function* () {
    yield ['Executes synchronous tasks', () => {
      ok(true)
    }]

    yield ['Executes asynchronous tasks', async () => {
      const result = await Promise.resolve(42)
      strictEqual(result, 42)
    }]
  }]

  // yield ['Isolation & Concurrency', async function* () {
  //   let sharedState = 0

  //   // yield ['Worker 0 errors without crashing workers', async () => {
  //   //   fail('boom.')
  //   // }]

  //   yield ['Worker 1 mutates state', async () => {
  //     await setTimeout(10)
  //     sharedState += 1
  //     strictEqual(sharedState, 1)
  //   }]

  //   yield ['Worker 2 isolates state (fails if concurrency=1, passes if >1)', async () => {
  //     // Because tests are pulled concurrently, this worker won't see Worker 1's delay
  //     strictEqual(sharedState, 0)
  //   }]
  // }, 2] // <- Overriding concurrency to 1 for this specific suite


  yield ['Modern Cancellation (Timeouts & Signals)', function* () {
    yield ['Native AbortSignal integration', async ({ signal }) => {
      // The signal is wired natively into the engine.
      // If options.timeout is reached, this rejects automatically.
      await new Promise((resolve, reject) => {
        const timer = global.setTimeout(resolve, 10)
        signal.addEventListener('abort', () => {
          global.clearTimeout(timer)
          reject(signal.reason)
        })
      })
      ok(!signal.aborted)
    }]

    yield ['Fails gracefully on timeout', async ({ signal }) => {
      strictEqual(signal.aborted, false)
      await setTimeout(10) // fixme: should this throw an Timeout exceeded?
      strictEqual(signal.aborted, true)
    }, { timeout: 5 }]
  }]

  yield ['Composition over Hooks (beforeEach paradigm)', function* () {
    // We wrap our tests in our Higher Order Generator
    yield* withDatabase([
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

  yield ['The Infinite Stream Paradigm', async function* () {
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

  yield ['Native V8 Language Features', async function* () {
    // Native Setup (beforeAll)
    const dbConnection = { active: true }

    try {
      yield ['Read simulated DB', () => {
        ok(dbConnection.active, 'Database should be active')
      }]

      yield ['Generative Fuzzing Loop (100 inline tests)', function* () {
        for (let i = 0; i < 10; i++) {
          yield [`Fuzzing case ${i}`, () => strictEqual(typeof i, 'number')]
        }
      }, 10] // Fuzzing loop processed by 10 parallel workers

    } finally {
      // Native Teardown (afterAll)
      dbConnection.active = false
    }

    yield ['Verify Teardown Execution', () => {
      strictEqual(dbConnection.active, false)
    }]
  }]
}


// Instead of magical hooks, we compose tests cleanly.
function* withDatabase(tests) {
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

async function* on(emitter, event) {
  let done = false
  emitter.once('close', () => { done = true })
  while (!done) {
    yield await new Promise(resolve => emitter.once(event, resolve))
  }
}
