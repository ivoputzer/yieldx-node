/*
import { describe, it } from 'node:test'
import { toLegacy } from 'yieldx/compat'

import myTestSuite from './suite.yieldx.test.js'

// Converts the stream into legacy AST blocks at runtime
await toLegacy(myTestSuite, { describe, it })
*/

export async function toLegacy (suite, externalModule) {
  const { describe, it } = externalModule

  const iterator = suite()

  for await (const [label, task, options] of iterator) {
    if (task?.constructor?.name.includes('Generator')) {
      // It's a suite
      describe(label, async () => {
        await toLegacy(task, externalModule)
      })
    } else {
      // It's a test
      const testFn = options?.skip ? it.skip : options?.todo ? it.todo : it
      testFn(label, async (externalContext) => {
        // Our context aligns with external libries such as node:test
        await task(externalContext)
      })
    }
  }
}
