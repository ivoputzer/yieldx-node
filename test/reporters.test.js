import { strictEqual, ok, match } from 'node:assert'
import { stripVTControlCharacters } from 'node:util'
import { test, createConsoleReporter, createDotReporter, createJsonlReporter } from '../index.js'

export default async function * suite () {
  yield test`Yieldx Reporters`(function * () {
    yield test`createConsoleReporter aggregates events and prints summary`(async () => {
      const stream = createMockStream()
      const reporter = createConsoleReporter(stream)

      reporter({ type: 'pass', label: 'Passing Test', path: ['Suite'], duration: 5 })
      reporter({ type: 'fail', label: 'Failing Test', path: ['Suite'], error: new Error('boom') })

      const stats = reporter({ type: 'end' })

      const output = stream.getOutput()

      match(output, /✔ Passing Test/, 'Must print pass')
      match(output, /✘ Failing Test/, 'Must print fail')
      match(output, /boom/, 'Must print error trace')

      // Verify aggregated stats
      strictEqual(stats.pass, 1)
      strictEqual(stats.fail, 1)

      //
      match(stripVTControlCharacters(output), /Passed: {2}1/)
      match(stripVTControlCharacters(output), /Failed: {2}1/)
    })

    yield test`createDotReporter prints minimal characters and buffers failures`(async () => {
      const stream = createMockStream()
      const reporter = createDotReporter(stream)

      reporter({ type: 'pass', label: 'T1' })
      reporter({ type: 'skip', label: 'T2' })
      reporter({ type: 'fail', label: 'T3', error: new Error('crash') })
      reporter({ type: 'end' })

      const output = stream.getOutput()

      // Should print the exact minimal dots/characters
      ok(output.includes('\x1b[32m.\x1b[0m\x1b[36mS\x1b[0m\x1b[31mF\x1b[0m'))

      // Should buffer the failure and print it at the end
      ok(output.includes('1) T3'))
      ok(output.includes('crash'))
    })

    yield test`createJsonlReporter outputs valid JSON lines`(async () => {
      const stream = createMockStream()
      const reporter = createJsonlReporter({ stdout: stream })

      reporter({ type: 'pass', label: 'Data', duration: 10 })

      const output = stream.getOutput().trim()
      const parsed = JSON.parse(output)

      strictEqual(parsed.type, 'pass')
      strictEqual(parsed.label, 'Data')
      strictEqual(parsed.duration, 10)
    })
  })
}

// Simple mock stream to capture writes natively
function createMockStream () {
  let output = ''
  return { write: (str) => { output += str }, getOutput: () => output }
}
