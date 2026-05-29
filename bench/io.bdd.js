import { describe, it } from 'node:test'
import { setTimeout } from 'node:timers/promises'

// Node:test concurrency is configured globally or via options object
describe('Network IO simulation', { concurrency: 1000 }, () => {
  for (let i = 0; i < 1000; i++) {
    it(`Fetch task ${i}`, async () => await setTimeout(10))
  }
})
