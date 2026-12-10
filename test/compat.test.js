import { strictEqual, deepStrictEqual, match } from 'node:assert'
import { execFile as execFileCb } from 'node:child_process'
import { promisify } from 'node:util'
import { toNative } from '../compat/index.js'
import { runEntry } from '../compat/to-native.js'

const execFile = promisify(execFileCb)

export default async function * suite () {
  yield ['.toNative(label, suite, runner)', function * () {
    yield ['Translates flat tests correctly', async () => {
      const fake = createFakeNodeTest()

      async function * FlatSuite () {
        yield ['Task 1', async () => {}]
        yield ['Task 2', async () => {}, { skip: true }]
      }

      await toNative('Virtual File', FlatSuite, fake.module)

      const root = fake.tree[0]
      strictEqual(root.name, 'Virtual File')
      strictEqual(root.children.length, 2)

      strictEqual(root.children[0].name, 'Task 1')
      deepStrictEqual(root.children[0].options, {})

      strictEqual(root.children[1].name, 'Task 2')
      deepStrictEqual(root.children[1].options, { skip: true }, 'Must pass options downstream')
    }]

    yield ['Aligns Context correctly for the DSL', async () => {
      const fake = createFakeNodeTest()
      let capturedContext = null

      async function * ContextSuite () {
        yield ['Capture Task', async (ctx) => {
          capturedContext = ctx
          ctx.diagnostic('Hello Native Reporter')
        }]
      }

      await toNative('Context Test', ContextSuite, fake.module)

      // 1. Assert Context injection
      strictEqual(typeof capturedContext.signal, 'object', 'Must inject AbortSignal')
      strictEqual(typeof capturedContext.mock, 'object', 'Must inject Native Mock API')

      // 2. Assert log routing
      const child = fake.tree[0].children[0]
      strictEqual(child.diagnostic[0], 'Hello Native Reporter', 'Must route ctx.log to t.diagnostic')
    }]

    yield ['Recursively maps nested generators', async () => {
      const fake = createFakeNodeTest()

      async function * NestedSuite () {
        yield ['Outer Task', async () => {}]
        yield ['Inner Suite', async function * () {
          yield ['Inner Task', async () => {}]
        }]
      }

      await toNative('Nested Test', NestedSuite, fake.module)

      const root = fake.tree[0]
      strictEqual(root.children.length, 2)
      strictEqual(root.children[1].name, 'Inner Suite')
      strictEqual(root.children[1].children[0].name, 'Inner Task', 'Must drill into sub-generators')
    }]
  }]

  yield ['.runEntry(file, active, load, bridge)', function * () {
    yield ['Skips when outside a test worker or missing file', async () => {
      strictEqual(await runEntry('suite.test.js', false), false)
      strictEqual(await runEntry('', true), false)
    }]

    yield ['Skips modules without a default generator export', async () => {
      const ran = await runEntry('plain.js', true, async () => ({ default: 42 }))
      strictEqual(ran, false)
    }]

    yield ['Bridges default generator exports to toNative', async () => {
      const calls = []
      async function * Gen () {}
      const ran = await runEntry(
        'test/dsl.test.js',
        true,
        async () => ({ default: Gen }),
        async (label, fn) => calls.push([label, fn])
      )
      strictEqual(ran, true)
      deepStrictEqual(calls, [['test/dsl.test.js', Gen]])
    }]
  }]

  yield ['--import hooks (e2e)', function * () {
    yield ['Executes yielded subtests via --import yieldx/compat/to-native', async () => {
      const { NODE_TEST_CONTEXT: _, NODE_TEST_WORKER_ID: __, ...env } = process.env
      const { stdout } = await execFile(
        process.execPath,
        ['--test', '--import', 'yieldx/compat/to-native', '--test-reporter=tap', 'test/dsl.test.js'],
        { env }
      )
      match(stdout, /ok 1 - test`` creates a standard execution tuple/)
      match(stdout, /1\.\.3/)
    }]

    yield ['Executes standalone suites via --import yieldx/register', async () => {
      const { stdout } = await execFile(
        process.execPath,
        ['--import', 'yieldx/register', 'test/dsl.test.js']
      )
      match(stdout, /test`` creates a standard execution tuple/)
      match(stdout, /ℹ tests 3/)
    }]
  }]
}

// Helper to intercept and capture node:test execution trees
function createFakeNodeTest () {
  const tree = []

  const runLevel = async (name, options, fn, target) => {
    const node = { name, options, children: [], diagnostic: [], context: null }
    target.push(node)

    // Simulate the native node:test TestContext (t)
    const t = {
      signal: new AbortController().signal,
      mock: { fn: () => {} },
      diagnostic: (msg) => node.diagnostic.push(msg),
      test: async (subName, subOpts, subFn) => runLevel(subName, subOpts, subFn, node.children)
    }

    if (fn) await fn(t)
  }

  return {
    module: { test: async (name, fn) => runLevel(name, {}, fn, tree) },
    tree
  }
}
