import test from 'node:test'
import { strictEqual } from 'node:assert'

test('Unit Benchmark (10k Tests)', async (t) => {
  for (let i = 0; i < 10_000; i++) {
    await t.test(`Math test ${i}`, () => strictEqual(1 + 1, 2))
  }
})
