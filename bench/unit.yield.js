import { strictEqual } from 'node:assert'

export default async function * () {
  yield ['Unit Benchmark (10k Tests)', function * () {
    for (let i = 0; i < 10_000; i++) {
      yield [`Math test ${i}`, () => strictEqual(1 + 1, 2)]
    }
  }]
}
