import { describe, it } from 'node:test'
import { strictEqual } from 'node:assert'

describe('Unit Benchmark (10k Tests)', () => {
  for (let i = 0; i < 10_000; i++) {
    it(`Math test ${i}`, () => strictEqual(1 + 1, 2))
  }
})
