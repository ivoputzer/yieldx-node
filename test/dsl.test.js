import { strictEqual, deepStrictEqual } from 'node:assert'
import { test, skip, todo, run, createConsoleReporter } from '../index.js'
import { toLegacy } from '../compat/index.js'

if (import.meta.main) {
  if (process.env.NODE_TEST_WORKER_ID !== undefined) {
    await toLegacy(suite, await import('node:test'))
  } else {
    run(import.meta.filename, suite, 1, createConsoleReporter())
  }
}

export default async function * suite () {
  yield test`yieldx DSL (Tagged Templates)`(function * () {
    yield test`test\`\` creates a standard execution tuple`(async () => {
      const dummyTask = async () => {}
      const variable = 'World'

      const tuple = test`Hello ${variable}`(dummyTask, { timeout: 100 })

      strictEqual(tuple.length, 3)
      strictEqual(tuple[0], 'Hello World', 'Must interpolate tagged template correctly')
      strictEqual(tuple[1], dummyTask, 'Must pass task reference perfectly')
      deepStrictEqual(tuple[2], { timeout: 100 }, 'Must pass options perfectly')
    })

    yield test`skip\`\` injects { skip: true } while preserving other options`(async () => {
      const dummyTask = async () => {}

      const tuple = skip`Flaky network test`(dummyTask, { timeout: 500, retries: 2 })

      strictEqual(tuple[0], 'Flaky network test')
      strictEqual(tuple[1], dummyTask)
      deepStrictEqual(
        tuple[2],
        { timeout: 500, retries: 2, skip: true },
        'Must merge skip flag into existing options'
      )
    })

    yield test`todo\`\` injects { todo: true } and gracefully handles missing tasks`(async () => {
      // 1. Todo with a task
      const dummyTask = async () => {}
      const tupleWithTask = todo`Refactor DB schema`(dummyTask, { timeout: 10 })

      strictEqual(tupleWithTask[0], 'Refactor DB schema')
      strictEqual(tupleWithTask[1], dummyTask)
      deepStrictEqual(tupleWithTask[2], { timeout: 10, todo: true })

      // 2. Todo without a task (Empty invocation)
      const tupleWithoutTask = todo`Implement websocket teardown`()

      strictEqual(tupleWithoutTask[0], 'Implement websocket teardown')
      strictEqual(tupleWithoutTask[1], undefined, 'Task must be undefined')
      deepStrictEqual(tupleWithoutTask[2], { todo: true }, 'Must still attach the todo flag')
    })
  })
}
