import { strictEqual } from 'node:assert'

export default async function * () {
  yield ['Database Wrapper', async function * () {
    for (let i = 0; i < 100; i++) {
      yield [`Transaction ${i}`, async () => {
        const db = { connected: true, data: [] } // Native Setup
        try {
          db.data.push(i)
          strictEqual(db.data[0], i)
        } finally {
          db.connected = false // Native Teardown
        }
      }]
    }
  }]
}
