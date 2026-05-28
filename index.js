// DSL
export const test = (str, ...args) => (task, options = {}) => [String.raw({ raw: str }, ...args), task, options]
export const skip = (str, ...args) => (task, options = {}) => [String.raw({ raw: str }, ...args), task, { ...options, skip: true }]
export const todo = (str, ...args) => (task, options = {}) => [String.raw({ raw: str }, ...args), task, { ...options, todo: true }]

// PRIMITIVE
export async function run (label, task, options = {}, notify = () => {}, depth = 0) {
  if (task?.constructor?.name.includes('Generator')) {
    notify?.({ type: 'suite', label, depth })
    const iterator = task()
    return Promise.all(
      Array.from({ length: options.concurrency || 1 }, async () => {
        for await (const [l, fn, childOptions] of iterator) {
          await run(l, fn, { ...options, ...childOptions }, notify, depth + 1)
        }
      })
    )
  }

  if (options.skip || options.todo || !task) {
    notify?.({ type: options.todo || !task ? 'todo' : 'skip', label, depth })
    return
  }

  const start = performance.now()

  let timeoutController = null
  let timeoutTimer = null

  if (options.timeout) {
    // not all tests use timeout/signal yet AbortController invocation is heavy
    timeoutController = new AbortController()
    timeoutTimer = setTimeout(() => timeoutController.abort(new Error(`Timeout: ${options.timeout}ms exceeded`)), options.timeout)
  }

  try {
    await task({
      signal: timeoutController?.signal,
      mock: undefined, // todo
      log: undefined, // todo
      deffered: undefined // todo
    })
    notify?.({ type: 'pass', label, depth, duration: performance.now() - start })
  } catch (error) {
    notify?.({ type: 'fail', label, depth, error, duration: performance.now() - start })
  } finally {
    if (timeoutTimer) clearTimeout(timeoutTimer)
  }
}

// HELPERS
export function retry (n, fn) {
  return async (context) => {
    let lastError
    for (let i = 0; i < n; i++) {
      try {
        return await fn(context)
      } catch (error) {
        lastError = error
      }
    }
    throw lastError
  }
}

export function * fuzz (dataset, labelFn, testFn, options = {}) {
  for (const data of dataset) {
    yield [labelFn(data), (context) => testFn(data, context), options]
  }
}

export function * wrap (tests, before = async () => { }, after = async () => { }) {
  for (const [name, fn, options] of tests) {
    yield [name, async context => {
      const { ...state } = await before(context) ?? {} // todo: eventually we should accept mutations on the context also
      const merged = { ...context, ...state }
      try {
        await fn(merged)
      } finally {
        await after(merged)
      }
    }, options]
  }
}

const formatSummary = (stats, duration) => `
\x1b[1m\x1b[34mYieldx Summary\x1b[0m
\x1b[32m✔ Passed:\x1b[0m  ${stats.pass}
\x1b[31m✘ Failed:\x1b[0m  ${stats.fail}
\x1b[36m- Skipped:\x1b[0m ${stats.skip}
\x1b[35m☐ Todo:\x1b[0m    ${stats.todo}
\x1b[90m⏱ Time:\x1b[0m    ${duration.toFixed(2)}ms
\n`

export const createConsoleReporter = (stream = process.stdout) => {
  const stats = { pass: 0, fail: 0, skip: 0, todo: 0, suite: 0 }
  const start = performance.now()

  return (event) => {
    if (event.type === 'end') {
      stream.write(formatSummary(stats, performance.now() - start))
      return stats
    }

    stats[event.type]++
    const indent = '  '.repeat(event.depth)

    if (event.type === 'suite') stream.write(`\x1b[34m${indent}▶ ${event.label}\x1b[0m\n`)
    else if (event.type === 'pass') stream.write(`\x1b[32m${indent}✔ ${event.label} \x1b[90m(${event.duration.toFixed(2)}ms)\x1b[0m\n`)
    else if (event.type === 'fail') stream.write(`\x1b[31m${indent}✘ ${event.label}\n${indent}  ${event.error?.stack ?? event.error}\x1b[0m\n`)
    else if (event.type === 'skip') stream.write(`\x1b[36m${indent}- ${event.label} (skipped)\x1b[0m\n`)
    else if (event.type === 'todo') stream.write(`\x1b[35m${indent}☐ ${event.label} (todo)\x1b[0m\n`)
  }
}

export const createDotReporter = (stream = process.stdout) => {
  const stats = { pass: 0, fail: 0, skip: 0, todo: 0, suite: 0 }
  const start = performance.now()
  const failures = []

  return (event) => {
    if (event.type === 'end') {
      stream.write('\n\n')
      failures.forEach((f, i) => stream.write(`\x1b[31m${i + 1}) ${f.label}\n  ${f.error?.stack ?? f.error}\x1b[0m\n\n`))
      stream.write(formatSummary(stats, performance.now() - start))
      return stats
    }

    stats[event.type]++
    if (event.type === 'pass') stream.write('\x1b[32m.\x1b[0m')
    else if (event.type === 'fail') { failures.push(event); stream.write('\x1b[31mF\x1b[0m') } else if (event.type === 'skip') stream.write('\x1b[36mS\x1b[0m')
    else if (event.type === 'todo') stream.write('\x1b[35mT\x1b[0m')
  }
}

export const createJsonlReporter = (stream = process.stdout) => {
  return (event) => stream.write(JSON.stringify(event) + '\n')
}

// @deprecated
export const consoleReporter = createConsoleReporter()

// @deprecated
export const jsonlReporter = createJsonlReporter()

// @deprecated
export const dotReporter = createDotReporter()
