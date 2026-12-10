#!/usr/bin/env node

import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { Worker } from 'node:worker_threads'
import { createConsoleReporter, formatSummary } from '../index.js'
import { runFile } from '../worker.js'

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

const options = {
  concurrency: parseInt(values.concurrency, 10) || 1,
  timeout: parseInt(values.timeout, 10) || 0
}
const parallel = parseInt(values.parallel, 10) || 1
const match = new RegExp(values.match)
const ignore = new RegExp(values.ignore)

try {
  const targets = positionals.length ? positionals : [process.cwd()]
  const files = targets.flatMap(t => Array.from(findFiles(t, match, ignore)))
  const start = performance.now()
  let globalStats

  if (parallel > 1) {
    process.stdout.write(`\n\x1b[34m\x1b[1myieldx\x1b[0m » Igniting ${parallel} Cores (Concurrency: ${options.concurrency})\n\n`)
    globalStats = await runWorkerPool(files, parallel, options)
    process.stdout.write(formatSummary(globalStats, performance.now() - start))
  } else {
    process.stdout.write(`\n\x1b[34m\x1b[1myieldx\x1b[0m » Single Thread (Concurrency: ${options.concurrency})\n\n`)
    globalStats = await runSerial(files, options)
  }

  if (globalStats.fail > 0) process.exitCode = 1
} catch (error) {
  process.stderr.write(`\x1b[31m\n✘ CLI Error: ${error.message}\x1b[0m\n`)
  process.exitCode = 1
}

function runWorkerPool (files, parallel, options) {
  return new Promise((resolve, reject) => {
    const globalStats = { pass: 0, fail: 0, skip: 0, todo: 0, suite: 0 }

    let fileIndex = 0
    let activeWorkers = Math.min(parallel, files.length)
    if (activeWorkers === 0) return resolve(globalStats)

    for (let i = 0; i < activeWorkers; i++) {
      const worker = new Worker(new URL('../worker.js', import.meta.url))

      // Dynamic Queue Load-Balancing: Worker asks for next file automatically
      worker.on('message', (msg) => {
        if (msg.type === 'error') return reject(new Error(msg.error))
        for (const key in msg.stats) globalStats[key] += msg.stats[key]

        if (fileIndex < files.length) worker.postMessage({ file: files[fileIndex++], options })
        else worker.postMessage('exit')
      })

      worker.on('error', reject)
      worker.on('exit', (code) => {
        if (code !== 0) return reject(new Error(`Worker exited with code ${code}`))
        if (--activeWorkers === 0) resolve(globalStats)
      })

      worker.postMessage({ file: files[fileIndex++], options }) // Ignite
    }
  })
}

async function runSerial (files, options) {
  const reporter = createConsoleReporter()
  for (const file of files) {
    const executed = await runFile(file, options, reporter)
    if (!executed) process.stderr.write(`\x1b[33m  ⚠ Skipped ${path.basename(file)}: No default generator exported.\x1b[0m\n`)
  }
  return reporter({ type: 'end' }) // ConsoleReporter natively prints summary on 'end'
}

export function * findFiles (base, match, ignore, { statSync, readdirSync } = fs, { resolve } = path) {
  if (ignore?.test(base)) return
  if (statSync(base).isFile()) {
    yield base
    return
  }
  for (const entry of readdirSync(base, { withFileTypes: true })) {
    const nextPath = resolve(base, entry.name)
    if (entry.isDirectory()) yield * findFiles(nextPath, match, ignore, { statSync, readdirSync }, { resolve })
    else if (match?.test(nextPath) ?? true) yield nextPath
  }
}
