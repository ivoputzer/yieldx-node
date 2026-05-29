yieldx
---
A hyper-minimalist, zero-dependency testing primitive and runner built on native V8 Asynchronous Generators. It can be up to **~35x faster** than the native `node:test` runner depending on how you decide to use it!

```text
Benchmark: 50,000 tests, 50,000 state injections, 50,000 microtask ticks.
  node --test : 4.562 s
  yieldx      : 0.126 s (126ms)
  => yieldx is 35.94x faster.
```

## The Philosophy
Modern testing frameworks (Jest, Mocha, Vitest, and even `node:test`) all share the same legacy architecture: **Eager AST Evaluation**. When they run a file, they load the entire test suite into memory, instantiate thousands of Class objects, build an Abstract Syntax Tree (AST), bind lifecycle arrays (`beforeEach`), and trigger the V8 Garbage Collector before a single test even executes.

- **Pull-Based Execution:** Test files are not eager arrays of objects held in memory. They are dynamic generators. Tests are only evaluated when a worker pulls them from the queue.

- **Infinite Streams:** Because of its `O(1)` memory footprint, you can yield tests from live websockets, generative fuzz-loops, or infinite data streams.

- **The Death of Hooks:** There are no `beforeAll` or `afterEach` hooks. We use native lexical scoping (`try / finally`) to guarantee teardowns natively within V8.

What remains is pure structural mechanics. `yieldx` is so lightweight you can use it to test live websockets, stream production access logs, or run infinite generative fuzzing loops with zero memory leaks.

## Installation
```bash
npm install yieldx
```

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
#### `.run(label, task, opts[, notify[, depth]])`
The concurrent recursive engine. It consumes generators, and injects the test-context into your functions.

```javascript
import { run, consoleReporter } from 'yieldx'
import suite from './my-test-suite.js'

// Executes the tests
await run('Root', suite, { concurrency: 4, timeout: 5000 }, consoleReporter)
```

You can also run you're tests direcly by verifying if the test file is being imported or executed.
```javascript
import { run, consoleReporter } from 'yieldx'

if (import.meta.main) {
  run(import.meta.filename, suite, 1, consoleReporter)
}

export default async function* suite () { ... }
```

#### `.consoleReporter(event) @deprecated`
A zero-dependency, streaming terminal reporter. Intercepts `{ type, label, error, duration }` events from the engine and prints them.

#### `.createConsoleReporter() -> consoleReporter(event)`
#### `.createDotReporter() -> dotReporter(evnet)`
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
      operations,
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
      (data) => strictEqual(data.a + data.b, data.sum),
      { concurrency: 2 }
    )
  })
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
# Run all tests with default CPU concurrency
npx yieldx

# Run tests with specific concurrency and a global 5000ms timeout
npx yieldx -c 4 -t 5000

# Filter tests by file path matching a regex
npx yieldx -m "auth\.test\.js$"
```

**Options:**
- `-c, --concurrency <number>`: Parallel workers (Default: `os.availableParallelism()`).
- `-t, --timeout <ms>`: Global test timeout (Default: `0` infinite).
- `-m, --match <regex>`: Filter files to execute.
- `-i, --ignore <regex>`: Filter files to execute.


## Legacy Bridge
If you want to run your tests in a legacy bdd environment like `node:test` we provide a simple bridge for doing it.
```javascript
import { describe, it } from 'node:test'
import { toLegacy } from 'yieldx/compat'
import defaultTestSuiteGenerator from './suite.yield.js'
 // converts the yield based test into legacy ast blocks at runtime
await toNative('Root Label', defaultTestSuiteGenerator)
// the resulting file can be safely used via `node --test suite.test.js` to run tests using node:test runner
```

Which is equivalent to:
```bash
node --import yieldx/register suite.yield.js
```
