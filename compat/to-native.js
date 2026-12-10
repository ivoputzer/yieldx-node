import { pathToFileURL } from 'node:url'
import { env, argv, cwd } from 'node:process'
import { relative } from 'node:path'
import { toNative } from './index.js'

const isWorker = Boolean(env.NODE_TEST_CONTEXT || env.NODE_TEST_WORKER_ID)

export async function runEntry (
  file = argv[1],
  active = isWorker,
  load = (f) => import(pathToFileURL(f).href),
  bridge = toNative
) {
  if (!active || !file) return false
  const self = await load(file)
  if (!self?.default?.constructor?.name.includes('Generator')) return false
  await bridge(relative(cwd(), file), self.default)
  return true
}

if (isWorker && argv[1]) setImmediate(runEntry)
