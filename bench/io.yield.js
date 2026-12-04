import { setTimeout } from 'node:timers/promises'

export default async function * () {
  yield ['Network IO simulation', function * () {
    for (let i = 0; i < 1000; i++) {
      yield [`Fetch task ${i}`, async () => await setTimeout(10)]
    }
  }, { concurrency: 1000 }] // Overlaps the event loop perfectly
}
