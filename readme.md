[![ci](https://img.shields.io/github/actions/workflow/status/ivoputzer/yieldx-node/ci.yml?style=flat-square&label=ci)](https://github.com/ivoputzer/yieldx-node/actions/workflows/ci.yml)
[![cd](https://img.shields.io/github/actions/workflow/status/ivoputzer/yieldx-node/cd.yml?style=flat-square&label=cd)](https://github.com/ivoputzer/yieldx-node/actions/workflows/cd.yml)
[![dependencies](https://img.shields.io/badge/dependencies-0-blue.svg?style=flat-square&colorB=44CC11)](package.json)
[![linter](https://img.shields.io/badge/style-neostandard-brightgreen.svg?style=flat-square)](https://github.com/neostandard/neostandard)
[![coverage](https://img.shields.io/coverallsCoverage/github/ivoputzer/yieldx-node?branch=main&style=flat-square)](https://coveralls.io/github/ivoputzer/yieldx-node?branch=main)
[![node](https://img.shields.io/badge/node-22.16%2B-blue.svg?style=flat-square)](https://nodejs.org/docs/latest-v22.x/api)
[![version](https://img.shields.io/npm/v/wss.svg?style=flat-square&colorB=007EC6)](https://www.npmjs.com/package/wss)
[![license](https://img.shields.io/badge/license-WTFNMFPL-blue.svg?style=flat-square&colorB=007EC6)](https://spdx.org/licenses/WTFNMFPL)

# YIELDX

> [!WARNING]
> **Early Draft / Proof of Concept (`0.0.0-draft`):** `yieldx` is experimental and **not production ready**. APIs, CLI flags, and behavior may change without notice — feel free to try it out and break things!

A hyper-minimalist, zero-dependency testing primitive and runner built on native V8 Asynchronous Generators.

Depending on your use case, `yieldx` can be up to **~35x faster** than standard test runners by avoiding eager AST generation and massive class instantiations.

```text
Benchmark: 50,000 tests, 50,000 state injections, 50,000 microtask ticks.
  node --test : 4.562 s
  yieldx      : 0.126 s (126ms)
  => yieldx is 35.94x faster.
```
[View full benchmark details](https://github.com/ivoputzer/yieldx-node/tree/main/bench)

## Why `yieldx`
Most testing frameworks load the entire test suite into memory before a single test runs. We take a different approach:
- **Pull-Based Execution:** Test files are dynamic generators, not eager arrays. Tests are only evaluated when the runner pulls them from the queue, resulting in an `O(1)` memory footprint.
- **Infinite Streams:** Because of its architecture, you can yield tests from live websockets, generative fuzz-loops, or infinite data streams without memory leaks.
- **Lexical Teardowns (No Hooks):** Instead of relying on `beforeEach` or `afterAll` hooks, `yieldx` utilizes native JavaScript lexical scoping (`try / finally`) to guarantee safe, isolated teardowns.
- **Functional Composition:** Provides powerful, pure-function helpers like `wrap` (for state injection), `retry` (for flakiness), and `fuzz` (for generative testing).
- **Assertion Agnostic:** `yieldx` provides the runner; you bring the assertions (`node:assert`, `chai`, etc.).

## Installation
```bash
npm install yieldx
```
<!--
## Quick Start
Tests in `yieldx` are just data. You can define them in two ways:

### 1. Pure JavaScript (Zero Imports)
Because the engine simply consumes generators yielding `[label, task, options]` tuples, you can write fully functional test suites without importing anything from `yieldx` at all!

```javascript
import { createServer } from 'node:http'
import { strictEqual } from 'node:assert'

export default async function* () {
  // Setup: Start a local server for this suite
  const server = createServer((req, res) => res.end('hello')).listen(8080)

  try {
    yield ['HTTP Suite', async function* () {

      yield ['Server returns 200 OK', async () => {
        const res = await fetch('http://localhost:8080')
        strictEqual(res.status, 200)
      }]

      yield ['Server responds with body', async () => {
        const res = await fetch('http://localhost:8080')
        strictEqual(await res.text(), 'hello')
      }]

    }]
  } finally {
    // Teardown: Guaranteed to run natively, even if tests throw errors
    server.close()
  }
}
```

### 2. The DSL (Recommended)
For a cleaner Developer Experience, `yieldx` provides a Domain Specific Language (DSL). These tagged-template functions generate the exact same tuples under the hood, but without the array boilerplate.

```javascript
import { strictEqual } from 'node:assert'
import { createServer } from 'node:http'
import { test, todo, skip, wrap } from 'yieldx'

// Reusable helper: Spins up and tears down a server for EACH test (beforeEach/afterEach)
const withServer = (tests) => wrap(
  tests,
  ({ mock, signal, diagnostic }) => {
    const server = createServer((req, res) => res.end('hello')).listen(8080)
    return { url: 'http://localhost:8080', server } // Returned properties are merged into context
  },
  ({ server, mock, signal, diagnostic }) => {
    server.close()
  }
)


export default async function* () {

  yield test`HTTP Suite` (function* () {

    // 2. Wrap your array of DSL tests. Each receives a fresh, isolated server context.
    yield* withServer([

      test`Server returns 200 OK` (async ({ url }) => {
        const res = await fetch(url)
        strictEqual(res.status, 200)
      }),

      test`Server responds with body` (async ({ url }) => {
        const res = await fetch(url)
        strictEqual(await res.text(), 'hello')
      })

    ])

    yield todo `` () => {
      // make an example using todo
    }

    yield skip`` (({mock}) => {
      // make an example using mocks
    })
  })



}
```
-->
## Usage
Simply define your tests as native generators yielding `[label, task, options]`.

### Raw Arrays
```javascript
import { strictEqual } from 'node:assert'

// Replace beforeAll/afterAll via before-try-finally
export default async function* () {
  yield ['Database Suite', async function* () {
    // before
    const db = await connect()
    try {
      // tests
      yield ['Write', () => db.insert()]
      yield ['Read', () => db.read()]
    } finally {
      // after
      await db.close()
    }
  }]

  // AbortSignals provided natively
  yield ['Network Suite', function* () {
    yield ['Fetch data', async ({ signal }) => {
      const res = await fetch('https://api.example.com', { signal })
      strictEqual(res.status, 200)
    }, { timeout: 1000 }] // Test specific timeouts via options
    yield ['Skip this!', () => ok(true), { skip: true }] // Test specific skip via options
  }]
}
```

### DSL (Tagged Templates)
For an elegant Developer Experience, `yieldx` provides a Domain Specific Language (DSL). These are pure tagged-template functions that curry your inputs and generate the exact same `[label, task, options]` tuples under the hood, but without the array boilerplate.

```javascript
import { strictEqual } from 'node:assert'
import { test, skip, todo } from 'yieldx'

export default async function* () {
  yield test`Core Mechanics` (async function* () {

    yield test`Executes async code flawlessly` (async ({ signal }) => {
      strictEqual(1, 1)
    }, { timeout: 500 })

    yield skip`Flaky legacy parser` (async () => {
      throw new Error('This will not run, but will report as skipped.')
    })

    yield todo`Implement the new GraphQL endpoints` () // Task is omitted!
  })
}
```

## API Reference

### 1. The Engine
#### `.run(label, task, opts[, notify[, path]])`
The concurrent recursive engine. It consumes generators, and injects the test-context into your functions.

```javascript
import { run, consoleReporter } from 'yieldx'
import suite from './my-test-suite.js'

// Executes the tests
await run('Root', suite, { concurrency: 4, timeout: 5000 }, consoleReporter)
```

You can also run your tests directly by verifying if the test file is being imported or executed.
```javascript
import { run, consoleReporter } from 'yieldx'

if (import.meta.main) {
  run(import.meta.filename, suite, { concurrency: 1 }, consoleReporter)
}

export default async function* suite () { ... }
```

#### `.consoleReporter(event) @deprecated`
A zero-dependency, streaming terminal reporter. Intercepts `{ type, label, error, duration }` events from the engine and prints them.

#### `.createConsoleReporter() -> consoleReporter(event)`
#### `.createDotReporter() -> dotReporter(event)`
#### `.createJsonlReporter() -> jsonlReporter(event)`

### 2. The DSL
#### `test` | `skip` | `todo`
Pure curried factories that return engine-compliant tuples.
```javascript
const myTest = test`Label` (async () => {}, { timeout: 100 })
// Returns: ["Label", async () => {}, { timeout: 100 }]
```

### 3. Utilities (Higher-Order Generators)
Because tests are pure functions, we compose them using standard JavaScript utilities instead of magical framework hooks.

#### `wrap(tests, beforeFn, afterFn)`
Replaces legacy `beforeEach` and `afterEach`. Wraps an iterable of tests, injecting state downstream. Teardown is guaranteed via native `try/finally`.

```javascript
import { wrap, test } from 'yieldx'

export default async function* () {
  yield test`Database operations` (function* () {

    const operations = function* () {
      yield test`Insert user` (async ({ db }) => db.insert('John'))
      yield test`Delete user` (async ({ db }) => db.delete('John'))
    }

    // Injects a fresh DB connection into every test
    yield* wrap(
      operations(),
      async () => ({ db: await connect() }), // before (setup)
      async ({ db }) => await db.close()     // after (teardown)
    )
  })
}
```

#### `fuzz(dataset, labelFn, testFn, opts)`
Unrolls a dataset into individual parallel tests. Perfect for generative testing.
```javascript
import { fuzz, test } from 'yieldx'
import { strictEqual } from 'node:assert'

export default async function* () {
  yield test`Math Fuzzing` (function* () {
    const dataset = [
      { a: 1, b: 2, sum: 3 },
      { a: -1, b: 1, sum: 0 }
    ]

    // Instantly yields independent tests to the runner
    yield* fuzz(
      dataset,
      (data) => `Calculates ${data.a} + ${data.b}`,
      (data) => strictEqual(data.a + data.b, data.sum)
    )
  }, { concurrency: 2 })
}
```

#### `retry(times, task)`
Replaces complex fault-tolerance configurations. Wraps a function and retries it `N` times before letting the engine capture the failure.
```javascript
import { retry, test } from 'yieldx'

export default async function* () {
  yield test`Flaky network request` (retry(3, async ({ signal }) => {
    const res = await fetch('https://api.example.com', { signal })
    if (!res.ok) throw new Error('Failed')
  }))
}
```

## CLI Usage

`yieldx` includes a zero-dependency CLI that automatically finds files matching `\.test\.js$` and ignites the engine.

```bash
# Run all tests (sequential by default)
npx yieldx

# Run tests with specific concurrency and a global 5000ms timeout
npx yieldx -c 4 -t 5000

# Filter tests by file path matching a regex
npx yieldx -m "auth\.test\.js$"
```

**Options:**
- `-c, --concurrency <number>`: Concurrency (Default: `1` sequential by default).
- `-p, --parallel <number>`: Parallel workers (Default: `1` sequential by default).
- `-t, --timeout <ms>`: Global test timeout (Default: `0` infinite).
- `-m, --match <regex>`: Filter files to execute.
- `-i, --ignore <regex>`: Filter files to execute.


## Native Bridges
1. If you want to run your tests in a legacy environment like `node:test` we provide a simple bridge for doing it.
```javascript
import { describe, it } from 'node:test'
import { toNative } from 'yieldx/compat'
import defaultTestSuiteGenerator from './suite.yield.js'
 // converts the yield based test into legacy ast blocks at runtime
await toNative('Root Label', defaultTestSuiteGenerator)
// the resulting file can be safely used via `node --test suite.test.js` to run tests using node:test runner
```
Which is equivalent to:
```bash
node --test --import yieldx/compat/to-native suite.yield.js
```

2. If you want to simply run your file without using the `yieldx` cli, you can use:

```javascript
import { run, createConsoleReporter } from 'yieldx'

if (import.meta.main) {
  await run(import.meta.filename, suite, { concurrency: 1 }, createConsoleReporter())
}

export default function * suite () { }
```
Which is equivalent to:
```bash
node --import yieldx/register suite.yield.js
```
