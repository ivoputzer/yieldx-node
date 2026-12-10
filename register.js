import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import process, { argv, cwd } from 'node:process'
import { relative } from 'node:path'
import { run, createConsoleReporter } from './index.js'

if (argv[1]) {
  const { values } = parseArgs({
    options: {
      concurrency: { short: 'c', type: 'string', default: '1' },
      timeout: { short: 't', type: 'string', default: '0' }
    },
    allowPositionals: true
  })

  setImmediate(async () => {
    const self = await import(pathToFileURL(argv[1]).href)
    if (!self?.default?.constructor?.name.includes('Generator')) return
    const reporter = createConsoleReporter()
    await run(relative(cwd(), argv[1]), self.default, {
      concurrency: parseInt(values.concurrency, 10) || 1,
      timeout: parseInt(values.timeout, 10) || 0
    }, reporter)
    const stats = reporter({ type: 'end' })
    if (stats.fail > 0) process.exitCode = 1
  })
}
