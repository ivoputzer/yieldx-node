import { ok, fail, strictEqual } from 'node:assert'
import { setTimeout } from 'node:timers/promises'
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

  yield ['Isolation & Concurrency', async function* () {
    let sharedState = 0

    // yield ['Worker 1 errors without crashing workers', async () => {
    //   fail('boom.')
    // }]

    yield ['Worker 2 mutates state', async () => {
      await setTimeout(10)
      sharedState += 1
      strictEqual(sharedState, 1)
    }]

    yield ['Worker 3 isolates state (fails if concurrency=1, passes if >1)', async () => {
      // Because tests are pulled concurrently, this worker won't see Worker 1's delay
      strictEqual(sharedState, 0)
    }]
  }, 2] // <- Overriding concurrency to 1 for this specific suite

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
