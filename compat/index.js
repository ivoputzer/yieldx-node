import runner from 'node:test'

/**
 *
 * @param {string} label - The top-level name for the test run (typically `import.meta.filename`).
 * @param {function(): AsyncGenerator} suite - The generator-based suite to execute.
 * @param {import('node:test')} [runner] - Optional custom runner function. Defaults to native `node:test`.
 * @returns {Promise<void>}
 */

export async function toNative (label, suite, { test } = runner) {
  await test(label, async (t) => {
    await run(suite, t, 1)
  })
}

/**
  * @note Concurrency Mechanics
  * We intentionally push `t.test` promises into an array rather than awaiting them directly.
  * Because generators are pull-based, awaiting them inline would bottleneck the loop.
  * Pushing them into an array feeds them to Node's engine instantly, allowing Node to
  * manage the concurrency natively.
  *
  * @private
  * @param {function(): AsyncGenerator<[string, Function, Object?]>} suite - The generator suite.
  * @param {Object} t - The parent runner context.
  * @param {number} [concurrency=1] - Active concurrency limit for sibling tests.
  * @returns {Promise<void>}
  */

async function run (suite, t, concurrency = 1) {
  const promises = []

  for await (const [label, task, options] of suite()) {
    const promise = t.test(label, options ?? {}, async (subT) => {
      if (task?.constructor?.name.includes('Generator')) {
        await run(task, subT, options?.concurrency)
      } else {
        await task(subT)
      }
    })

    if (concurrency > 1 || options?.concurrency > 1) {
      promises.push(promise)
    } else {
      await promise
    }
  }

  if (promises.length > 0) await Promise.all(promises)
}
