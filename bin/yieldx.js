#!/usr/bin/env node

import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { exit } from 'node:process'
import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { run, createConsoleReporter, createFlatReporter, formatSummary } from '../index.js'

const { values, positionals } = parseArgs({
  options: {
    concurrency: { short: 'c', type: 'string', default: '1' },
    parallel: { short: 'p', type: 'string', default: '1' },
    timeout: { short: 't', type: 'string', default: '0' },
    match: { short: 'm', type: 'string', default: '\\.test\\.js$' },
    ignore: { short: 'i', type: 'string', default: '(^|\\/)(node_modules|\\.git)(\\/|$)' }
  },
  allowPositionals: true
})

const concurrency = parseInt(values.concurrency, 10) || 1
const parallel = parseInt(values.parallel, 10) || 1
const timeout = parseInt(values.timeout, 10) || 0
const match = new RegExp(values.match)
const ignore = new RegExp(values.ignore)

if (!isMainThread) {
  // ==========================================
  // 1. WORKER THREAD: Execute and return stats
  // ==========================================
  parentPort.on('message', async (msg) => {
    if (msg === 'exit') return exit(0) // Graceful shutdown

    try {
      const { file, concurrency, timeout } = msg
      const module = await import(pathToFileURL(file).href)
      const suite = module.default

      if (!suite) {
        return parentPort.postMessage({ type: 'done', stats: { pass: 0, fail: 0, skip: 0, todo: 0, suite: 0 } })
      }

      const prefix = path.basename(file)
      const reporter = createFlatReporter(prefix)

      await run(prefix, suite, { concurrency, timeout }, reporter, [])
      parentPort.postMessage({ type: 'done', stats: reporter({ type: 'end' }) })
    } catch (error) {
      parentPort.postMessage({ type: 'error', error: error.message })
    }
  })
} else {
  // ==========================================
  // 2. MASTER THREAD: Orchestration Engines
  // ==========================================
  (async () => {
    try {
      const targets = positionals.length ? positionals : [process.cwd()]
      console.log('targets:', targets)

      // console.log('find:', Array.from(findFiles(targets, match, ignore)))

      const files = targets.flatMap(t => Array.from(findFiles(t, match, ignore)))
      console.log('files:', files)

      const start = performance.now()
      let globalStats

      if (parallel > 1) {
        process.stdout.write(`\n\x1b[34m\x1b[1myieldx\x1b[0m » Igniting ${parallel} Cores (Concurrency: ${concurrency})\n\n`)
        globalStats = await runWorkerPool(files, parallel, concurrency, timeout)
        process.stdout.write(formatSummary(globalStats, performance.now() - start))
      } else {
        process.stdout.write(`\n\x1b[34m\x1b[1myieldx\x1b[0m » Single Thread (Concurrency: ${concurrency})\n\n`)
        globalStats = await runSerial(files, concurrency, timeout)
        // runSerial relies on createConsoleReporter which natively prints formatSummary
      }

      if (globalStats.fail > 0) process.exitCode = 1
    } catch (error) {
      process.stderr.write(`\x1b[31m\n✘ CLI Error: ${error.message}\x1b[0m\n`)
      console.error(error)
      process.exitCode = 1
    }
  })()
}

// --- Structural Helpers ---

async function runWorkerPool (files, parallel, concurrency, timeout) {
  const { promise, resolve, reject } = Promise.withResolvers()
  const globalStats = { pass: 0, fail: 0, skip: 0, todo: 0, suite: 0 }

  let fileIndex = 0
  let activeWorkers = Math.min(parallel, files.length)
  if (activeWorkers === 0) resolve(globalStats)

  for (let i = 0; i < activeWorkers; i++) {
    const worker = new Worker(new URL(import.meta.url))

    const next = () => {
      if (fileIndex >= files.length) return worker.postMessage('exit')
      worker.postMessage({ file: files[fileIndex++], concurrency, timeout })
    }

    worker.on('message', (msg) => {
      if (msg.type === 'error') return reject(new Error(msg.error))
      for (const key in msg.stats) globalStats[key] += msg.stats[key]
      next()
    })

    worker.on('error', reject)
    worker.on('exit', (code) => {
      if (code !== 0) return reject(new Error(`Worker exited with code ${code}`))
      activeWorkers--
      if (activeWorkers === 0) resolve(globalStats)
    })

    next() // Ignite initial job
  }

  return promise
}

async function runSerial (files, concurrency, timeout) {
  const reporter = createConsoleReporter()
  for (const file of files) {
    const module = await import(pathToFileURL(file).href)
    const suite = module.default

    if (!suite) {
      process.stderr.write(`\x1b[33m  ⚠ Skipped ${path.basename(file)}: No default generator exported.\x1b[0m\n`)
      continue
    }

    await run(path.relative(process.cwd(), file), suite, { concurrency, timeout }, reporter, [])
  }
  return reporter({ type: 'end' })
}

export function * findFiles (base, match, ignore, { statSync, readdirSync } = fs, { resolve } = path) {
  if (ignore?.test(base)) return
  if (statSync(base).isFile()) {
    yield base
    return
  }
  for (const entry of readdirSync(base, { withFileTypes: true })) {
    const nextPath = resolve(base, entry.name)
    if (entry.isDirectory()) {
      yield * findFiles(nextPath, match, ignore, { statSync, readdirSync }, { resolve })
    } else if (match?.test(nextPath) ?? true) {
      yield nextPath
    }
  }
}
