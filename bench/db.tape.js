import test from 'node:test'
import { strictEqual } from 'node:assert'

test('Database Wrapper', async (t) => {
  let db

  t.beforeEach(() => {
    db = { connected: true, data: [] } // Local Setup
  })

  t.afterEach(() => {
    db.connected = false // Local Teardown
  })

  for (let i = 0; i < 100; i++) {
    await t.test(`Transaction ${i}`, () => {
      db.data.push(i)
      strictEqual(db.data[0], i)
    })
  }
})
