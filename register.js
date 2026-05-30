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
  allowPositionals: false // todo: consider looping through positionals also
})

registerHooks({
  load (url, context, next) {
    const result = next(url, context)

    if (file === url) {
      const path = relative(cwd(), argv[1])
      const module = new URL('./index.js', import.meta.url).href
      const source = `${result.source}\n
setImmediate(async (url, label, options, { run, createConsoleReporter }) => {
  try {
    const self = await import(url)
    if (self.default?.constructor?.name.includes('Generator')) {
      const reporter = createConsoleReporter()
      await run(label, self.default, options, reporter)
      reporter({type: 'end'})
    }
  } catch {
    // Quietly fail if the file doesnt export a default generator
  }
}, '${url}', '${path}', { concurrency: ${parseInt(concurrency, 10)}, timeout: ${parseInt(timeout, 10)} } , await import('${module}'))\n`
      return { ...result, source }
    }
    return result
  }
})
