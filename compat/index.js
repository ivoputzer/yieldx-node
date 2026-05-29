/*
import { describe, it } from 'node:test'
import { toLegacy } from 'yieldx/compat'

import myTestSuite from './suite.yieldx.test.js'

// Converts the stream into legacy AST blocks at runtime
await toLegacy('label', myTestSuite, { describe, it })
*/

export async function toLegacy (label, fn, external, parentContext) {
  const { test } = external ?? await import('node:test')

  // Await the root test to ensure the process respects the async execution
  await test(label, async (t) => await runSuite(fn, external, t, 1))
}

async function runSuite (suite, external, t, suiteConcurrency = 1) {
  const promises = []

  for await (const [label, task, options] of suite()) {
    const isGenerator = task?.constructor?.name.includes('Generator')

    const promise = t.test(label, options ?? {}, async (context) => {
      if (isGenerator) {
        const nextConcurrency = options?.concurrency ?? 1
        await runSuite(task, external, context, nextConcurrency)
      } else {
        await task(context)
      }
    })

    const isConcurrent = suiteConcurrency > 1 || options?.concurrency > 1

    if (isConcurrent) {
      promises.push(promise)
    } else {
      await promise
    }
  }

  if (promises.length > 0) {
    await Promise.all(promises)
  }
}
