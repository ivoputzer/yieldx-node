import test from 'node:test'
import { setTimeout } from 'node:timers/promises'

test('Network IO simulation', { concurrency: 1000 }, async (t) => {
  const subtests = []

  for (let i = 0; i < 1000; i++) {
    subtests.push(t.test(`Fetch task ${i}`, async () => await setTimeout(10)))
  }

  await Promise.all(subtests)
})
