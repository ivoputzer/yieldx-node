// DSL
export const test = (str, ...args) => (task, options = {}) => [String.raw({ raw: str }, ...args), task, options]
export const skip = (str, ...args) => (task, options = {}) => [String.raw({ raw: str }, ...args), task, { ...options, skip: true }]
export const todo = (str, ...args) => (task, options = {}) => [String.raw({ raw: str }, ...args), task, { ...options, todo: true }]

// PRIMITIVE
export const execute = (fn, context, timeout, controller, { setTimeout, clearTimeout } = globalThis) => new Promise((resolve, reject) => {
  let timer

  const finish = (err) => {
    if (timer) clearTimeout(timer)
    err ? reject(err) : resolve()
  }

  if (timeout) {
    timer = setTimeout(() => {
      const err = new Error(`Timeout: ${timeout}ms exceeded`)
      controller?.abort(err)
      finish(err)
    }, timeout)
  }

  try {
    if (!fn) return finish()
    const result = fn(context)
    if (result?.then) result.then(() => finish(), finish)
    else finish()
  } catch (err) {
    finish(err)
  }
})

export async function run (label, task, options = {}, notify = () => { }, path = []) {
  if (task?.constructor?.name.includes('Generator')) {
    notify?.({ type: 'suite', label, path })
    const iterator = task()
    return Promise.all(
      Array.from({ length: options.concurrency || 1 }, async () => {
        for await (const [l, fn, childOptions] of iterator) {
          await run(l, fn, { ...options, ...childOptions }, notify, [...path, label])
        }
      })
    )
  }

  if (options.skip || options.todo || !task) {
    notify?.({ type: options.todo || !task ? 'todo' : 'skip', label, path })
    return
  }

  const start = performance.now()
  const timeoutController = options.timeout ? new AbortController() : undefined
  const context = {
    mock: Function.prototype, // todo
    diagnostic: Function.prototype, // todo
    signal: timeoutController?.signal
  }

  try {
    await execute(task, context, options.timeout, timeoutController)
    notify?.({ type: 'pass', label, path, duration: performance.now() - start })
  } catch (error) {
    notify?.({ type: 'fail', label, path, error, duration: performance.now() - start })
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

export const formatSummary = (stats, duration) => `
ℹ tests ${stats.pass + stats.fail + stats.skip + stats.todo}
ℹ suites 0
ℹ pass ${stats.pass}
ℹ fail ${stats.fail}
ℹ cancelled 0
ℹ skipped ${stats.skip}
ℹ todo ${stats.todo}
ℹ duration_ms ${duration.toFixed(6)}\n`
// \x1b[1m\x1b[34mSummary\x1b[0m
// \x1b[32m✔ Passed:\x1b[0m  ${stats.pass}
// \x1b[31m✘ Failed:\x1b[0m  ${stats.fail}
// \x1b[36m- Skipped:\x1b[0m ${stats.skip}
// \x1b[35m☐ Todo:\x1b[0m    ${stats.todo}
// \x1b[90m⏱ Time:\x1b[0m    ${duration.toFixed(2)}ms

export const createConsoleReporter = (stream = process.stdout) => {
  const stats = { pass: 0, fail: 0, skip: 0, todo: 0, suite: 0 }
  const start = performance.now()
  let lastPath = []

  return (event) => {
    if (event.type === 'end') {
      stream.write(formatSummary(stats, performance.now() - start))
      return stats
    }

    stats[event.type]++
    const currentPath = event.path || []

    // Using a single output string ensures atomic V8 process writes across concurrent workers
    let out = ''
    let d = 0

    // Find the common ancestor context
    while (d < lastPath.length && d < currentPath.length && lastPath[d] === currentPath[d]) d++

    // Reconstruct missing visual branches
    for (let i = d; i < currentPath.length; i++) {
      out += `\x1b[34m${'  '.repeat(i)}▶ ${currentPath[i]}\x1b[0m\n`
    }

    const indent = '  '.repeat(currentPath.length)

    if (event.type === 'suite') {
      out += `\x1b[34m${indent}▶ ${event.label}\x1b[0m\n`
      lastPath = [...currentPath, event.label]
    } else {
      lastPath = currentPath
      if (event.type === 'pass') out += `\x1b[32m${indent}✔ ${event.label} \x1b[90m(${event.duration.toFixed(6)}ms)\x1b[0m\n`
      else if (event.type === 'fail') out += `\x1b[31m${indent}✘ ${event.label}\n${indent}  ${event.error?.stack ?? event.error}\x1b[0m\n`
      else if (event.type === 'skip') out += `\x1b[36m${indent}- ${event.label} (skipped)\x1b[0m\n`
      else if (event.type === 'todo') out += `\x1b[35m${indent}☐ ${event.label} (todo)\x1b[0m\n`
    }

    if (out) stream.write(out)
  }
}

export const createDotReporter = (stream = process.stdout) => {
  const stats = { pass: 0, fail: 0, skip: 0, todo: 0, suite: 0 }
  const start = performance.now()
  const failures = []

  return (event) => {
    if (event.type === 'end') {
      stream.write('\n\n')
      failures.forEach((f, i) => {
        const fullPath = (f.path || []).concat(f.label).join(' › ')
        stream.write(`\x1b[31m${i + 1}) ${fullPath}\n  ${f.error?.stack ?? f.error}\x1b[0m\n\n`)
      })
      stream.write(formatSummary(stats, performance.now() - start))
      return stats
    }

    stats[event.type]++
    if (event.type === 'pass') stream.write('\x1b[32m.\x1b[0m')
    else if (event.type === 'fail') { failures.push(event); stream.write('\x1b[31mF\x1b[0m') } else if (event.type === 'skip') stream.write('\x1b[36mS\x1b[0m')
    else if (event.type === 'todo') stream.write('\x1b[35mT\x1b[0m')
  }
}

export const createJsonlReporter = ({ stdout } = process) => {
  return (event) => stdout.write(JSON.stringify(event) + '\n')
}

export const createFlatReporter = (prefix, stream = process.stdout) => {
  const stats = { pass: 0, fail: 0, skip: 0, todo: 0, suite: 0 }
  const pfx = `\x1b[90m[${prefix}]\x1b[0m`

  return (event) => {
    if (event.type === 'end') return stats // Return raw stats to the worker without printing summary

    stats[event.type]++
    if (event.type === 'suite') return // Skip suite headers in flat mode

    const fullPath = (event.path || []).concat(event.label).join(' › ')

    // We construct the string in memory and call stream.write() exactly once per event to ensure atomic I/O
    let out = ''
    if (event.type === 'pass') out = `${pfx} \x1b[32m✔ ${fullPath} \x1b[90m(${event.duration.toFixed(2)}ms)\x1b[0m\n`
    else if (event.type === 'fail') out = `${pfx} \x1b[31m✘ ${fullPath}\n    ${event.error?.stack ?? event.error}\x1b[0m\n`
    else if (event.type === 'skip') out = `${pfx} \x1b[36m- ${fullPath} (skipped)\x1b[0m\n`
    else if (event.type === 'todo') out = `${pfx} \x1b[35m☐ ${fullPath} (todo)\x1b[0m\n`

    if (out) stream.write(out)
  }
}

// @deprecated
export const consoleReporter = createConsoleReporter()

// @deprecated
export const jsonlReporter = createJsonlReporter()

// @deprecated
export const dotReporter = createDotReporter()

// @deprecated
export const flatReporter = createFlatReporter()
