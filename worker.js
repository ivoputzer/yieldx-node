import path from 'node:path'
import { exit } from 'node:process'
import { pathToFileURL } from 'node:url'
import { isMainThread, parentPort } from 'node:worker_threads'
import { run, createFlatReporter } from './index.js'

// Fixme: i feel like this should be moved away from here
// Shared logic used by both the Single-Thread Orchestrator and the Multi-Thread Workers
export async function runFile (file, options, reporter) {
  const module = await import(pathToFileURL(file).href)
  if (!module.default) return false // Instruct caller that it was skipped
  await run(path.relative(process.cwd(), file), module.default, options, reporter, [])
  return true
}

// Worker Thread Boundary
if (!isMainThread && parentPort) {
  parentPort.on('message', async (msg) => {
    if (msg === 'exit') return exit(0)

    try {
      const reporter = createFlatReporter(path.basename(msg.file))
      await runFile(msg.file, msg.options, reporter)

      // We only call { type: 'end' } to extract the stats, FlatReporter doesn't print a summary
      parentPort.postMessage({ type: 'done', stats: reporter({ type: 'end' }) })
    } catch (error) {
      parentPort.postMessage({ type: 'error', error: error.message })
    }
  })
}
