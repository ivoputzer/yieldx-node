// eslint-disable-next-line n/no-unsupported-features/node-builtins
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { env, argv, cwd } from 'node:process'
import { relative } from 'node:path'

const { NODE_TEST_WORKER_ID } = env
const TEST_FILE_URL = pathToFileURL(argv[1]).href

registerHooks({
  load (url, context, next) {
    const result = next(url, context)

    if (NODE_TEST_WORKER_ID && TEST_FILE_URL === url) {
      const path = relative(cwd(), argv[1])
      const compat = new URL('./index.js', import.meta.url).href
      const source = `${result.source}\n
setImmediate(async (url, label, { toNative }) => {
  try {
    const self = await import(url)
    if (self?.default?.constructor?.name.includes('Generator')) await toNative(label, self.default)
  } catch {
    // Quietly fail if the file doesnt export a default generator
  }
}, '${url}', '${path}', await import('${compat}'))\n`
      return { ...result, source }
    }

    return result
  }
})
