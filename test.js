import { ok, fail, strictEqual } from 'node:assert'
import { run } from './index.js'

run('Engine Architecture', async function* () {
  yield ['Handles synchronous primitives', () => {
    ok(true, 'Boolean primitive resolution failed.')
  }]
  yield ['Isolates errors without crashing parallel workers', async () => {
    try {
      strictEqual(1, 2)
    } catch (err) {
      ok(err.name === 'AssertionError')
    }
  }]
  yield ['Handles failures', () => {
    fail('boom.')
  }]
  yield ['Supports nested test queues natively', function * () {
    yield ['Inner task 1', () => ok(1)]
    yield ['Inner task 2', () => ok(1)]
  }]
}, 3)
