// eslint-disable-next-line n/no-unsupported-features/node-builtins
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { env, argv } from 'node:process'

const { NODE_TEST_WORKER_ID } = env
const TEST_FILE_URL = pathToFileURL(argv[1]).href

registerHooks({
  load (url, context, next) {
    const result = next(url, context)

    if (NODE_TEST_WORKER_ID && TEST_FILE_URL === url) {
      const source = `${result.source}\n
setImmediate(async () => {
  try {
    const self = await import('${url}');
    if (self.default?.constructor?.name.includes('Generator')) {
      const { toNative } = await import('${new URL('./index.js', import.meta.url).href}');
      await toNative('${url}', self.default);
    }
  } catch {
    // Quietly fail if the file isn't a generator
  }
});\n`
      return { ...result, source }
    }

    return result
  }
})
