export const retry = (times, fn) => async (ctx) => {
  let lastError
  for (let i = 0; i < times; i++) {
    try { return await fn(ctx) } catch (err) { lastError = err }
  }
  throw lastError
}

export function* fuzz(dataset, labelFn, testFn, opts = {}) {
  for (const data of dataset) {
    yield [labelFn(data), (ctx) => testFn(data, ctx), opts]
  }
}

export function* wrap(tests, before = async () => { }, after = async () => { }) {
  for (const [name, fn, options] of tests) {
    yield [name, async context => {
      const { ...state } = await before(context) ?? {}
      const merged = {...context, ...state}
      try {
        await fn(merged)
      } finally {
        await after(merged)
      }
    }, options]
  }
}

export const test = (str, ...args) => (task, opts = {}) => [String.raw({ raw: str }, ...args), task, opts]
export const skip = (str, ...args) => (task, opts = {}) => [String.raw({ raw: str }, ...args), task, { ...opts, skip: true }]
export const todo = (str, ...args) => (task, opts = {}) => [String.raw({ raw: str }, ...args), task, { ...opts, todo: true }]

export async function run(label, task, opts = {}, emit, depth = 0) {
  if (task?.constructor?.name.includes('Generator')) {
    emit?.({ type: 'suite', label, depth })
    const iterator = task()
    return Promise.all(Array.from({ length: opts.concurrency || 1 }, async () => {
      for await (const [l, fn, childOpts] of iterator) {
        await run(l, fn, { ...opts, ...childOpts }, emit, depth + 1)
      }
    }))
  }

  if (opts.skip || opts.todo || !task) {
    emit?.({ type: opts.todo || !task ? 'todo' : 'skip', label, depth })
    return
  }

  const start = performance.now()
  const controller = new AbortController()
  const timer = opts.timeout ? setTimeout(() => controller.abort(new Error(`Timeout: ${opts.timeout}ms exceeded`)), opts.timeout) : null

  try {
    await task({ signal: controller.signal })
    emit?.({ type: 'pass', label, depth, duration: performance.now() - start })
  } catch (error) {
    emit?.({ type: 'fail', label, depth, error, duration: performance.now() - start })
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export function consoleReporter(event) {
  const indent = '  '.repeat(event.depth)
  if (event.type === 'suite') {
    process.stdout.write(`\x1b[34m${indent}▶ ${event.label}\x1b[0m\n`)
  } else if (event.type === 'pass') {
    process.stdout.write(`\x1b[32m${indent}✔ ${event.label} \x1b[90m(${event.duration.toFixed(2)}ms)\x1b[0m\n`)
  } else if (event.type === 'fail') {
    process.exitCode = 1
    process.stderr.write(`\x1b[31m${indent}✘ ${event.label}\n${indent}  ${event.error?.stack ?? event.error}\x1b[0m\n`)
  } else if (event.type === 'skip') {
    process.stdout.write(`\x1b[36m${indent}- ${event.label} (skipped)\x1b[0m\n`)
  } else if (event.type === 'todo') {
    process.stdout.write(`\x1b[35m${indent}☐ ${event.label} (todo)\x1b[0m\n`)
  }
}
