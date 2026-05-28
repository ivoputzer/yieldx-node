#!/usr/bin/env node

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { run, createConsoleReporter } from '../index.js'
// import { legacyModule } from '../compat/bdd.js'

const { values, positionals } = parseArgs({
  options: {
    concurrency: { short: 'c', type: 'string', default: `${os.availableParallelism()}` },
    timeout: { short: 't', type: 'string', default: '0' },
    match: { short: 'm', type: 'string', default: '\\.test\\.js$' },
    ignore: { short: 'i', type: 'string', default: '(^|\\/)(node_modules|\\.git)(\\/|$)' },
    register: { short: 'r', type: 'boolean', default: false }
  },
  allowPositionals: true
})

const concurrency = parseInt(values.concurrency, 10) || 1 // the logic about this is flawed! since we rely on one event-loop we should not use os.availableParallelism to define concurrency!
const timeout = parseInt(values.timeout, 10) || 0
const match = new RegExp(values.match)
const ignore = new RegExp(values.ignore)

// Since we're on a single process and dont spawn anything we might not need this
// const registerPath = fileURLToPath(new URL('../compat/register.js', import.meta.url))

try {
  process.stdout.write(`\n\x1b[34m\x1b[1myieldx\x1b[0m » Igniting ${concurrency} Cores\n\n`)
  const targets = positionals.length ? positionals : [process.cwd()]
  const reporter = createConsoleReporter()

  for (const target of targets) {
    for (const file of findFiles(target, match, ignore)) {
      const module = await import(pathToFileURL(file).href)
      const suite = module.default // ?? popExtractedSuite()

      if (!suite) {
        process.stderr.write(`\x1b[33m  ⚠ Skipped ${path.basename(file)}: No default generator exported.\x1b[0m\n`)
        continue
      }

      await run(path.relative(process.cwd(), file), suite, { concurrency, timeout }, reporter)
    }
  }
  const stats = reporter({ type: 'end' })
  if (stats.fail > 0) process.exitCode = 1
} catch (error) {
  process.stderr.write(`\x1b[31m\n✘ CLI Error: ${error.message}\x1b[0m\n`)
  process.exitCode = 1
}

export function * findFiles (base, match, ignore, { statSync, readdirSync } = fs, { resolve } = path) {
  if (ignore?.test(base)) return
  if (statSync(base).isFile()) {
    yield base
    return
  }
  for (const entry of readdirSync(base, { withFileTypes: true })) {
    const path = resolve(base, entry.name)
    if (entry.isDirectory()) {
      yield * findFiles(path, match, ignore, { statSync, readdirSync }, { resolve })
    } else if (match?.test(path) ?? true) {
      yield path
    }
  }
}
