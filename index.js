export async function run(label, task, concurrency = 1, emit, depth = 0) {
  if (task?.constructor?.name.includes('Generator')) {
    emit?.({ type: 'suite', label, depth })
    const iterator = task()
    const workers = Array.from({ length: concurrency }, async () => {
      for await (const [label, task, childConcurrency] of iterator) {
        await run(label, task, childConcurrency ?? concurrency, emit, depth + 1)
      }
    })
    return await Promise.all(workers)
  }

  const start = performance.now()
  try {
    await task()
    emit?.({ type: 'pass', label, depth, duration: performance.now() - start })
  } catch (error) {
    emit?.({ type: 'fail', label, depth, error, duration: performance.now() - start })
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
  }
}
