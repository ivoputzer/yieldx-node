import { strictEqual, deepStrictEqual } from 'node:assert'
import { toLegacy } from '../compat/index.js'
import { run, createConsoleReporter } from '../index.js'

if (process.env.NODE_TEST_WORKER_ID !== undefined) {
  await toLegacy(import.meta.filename, suite, await import('node:test'))
} else if (import.meta.main) {
  run(import.meta.filename, suite, 1, createConsoleReporter())
}

export default async function * suite () {
  yield ['.toLegacy(label, suite, runner)', function * () {
    yield ['Translates flat tests correctly', async () => {
      const fake = createFakeNodeTest()

      async function * FlatSuite () {
        yield ['Task 1', async () => {}]
        yield ['Task 2', async () => {}, { skip: true }]
      }

      await toLegacy('Virtual File', FlatSuite, fake.module)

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

      await toLegacy('Context Test', ContextSuite, fake.module)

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

      await toLegacy('Nested Test', NestedSuite, fake.module)

      const root = fake.tree[0]
      strictEqual(root.children.length, 2)
      strictEqual(root.children[1].name, 'Inner Suite')
      strictEqual(root.children[1].children[0].name, 'Inner Task', 'Must drill into sub-generators')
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
