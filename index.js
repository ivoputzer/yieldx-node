export async function run (label, fn, concurrency = 1, indent = '') {
  if (fn?.constructor?.name.includes('Generator')) {
    console.log(`${indent}▶ ${label}`)
    const iterator = fn()
    return Promise.all(
      Array.from({ length: concurrency }, async () => {
        for await (const [label, fn] of iterator) await run(label, fn, concurrency, `${indent}  `)
      })
    )
  }
  try {
    await fn()
    console.log(`${indent}✔ ${label}`)
  } catch (error) {
    console.error(`${indent}✘ ${label}\n${indent}${error?.stack ?? error}`)
  }
}
