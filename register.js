// eslint-disable-next-line n/no-unsupported-features/node-builtins
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { argv, cwd } from 'node:process'
import { relative } from 'node:path'

const file = pathToFileURL(argv[1]).href

const { values: { concurrency, timeout } } = parseArgs({
  options: {
    concurrency: { short: 'c', type: 'string', default: '1' },
    timeout: { short: 't', type: 'string', default: '0' },
  },
  allowPositionals: true
})

registerHooks({
  load (url, context, next) {
    const result = next(url, context)

    if (file === url) {
      const source = `${result.source}\n
setImmediate(async () => {
  try {
    const self = await import('${url}')
    if (self.default?.constructor?.name.includes('Generator')) {
      const { run, createConsoleReporter } = await import('${new URL('./index.js', import.meta.url).href}')

      const reporter = createConsoleReporter()
      await run('${argv[1]}', self.default, { concurrency: ${parseInt(concurrency, 10)}, timeout: ${parseInt(timeout, 10)} }, reporter)
      reporter({type: 'end'})
      // for (const file of positionals) {
      //   todo consider handlings this in future
      // }
    }
  } catch {
    // Quietly fail if the file isn't a generator
  }
})\n`
      return { ...result, source }
    }
    return result
  }
})
