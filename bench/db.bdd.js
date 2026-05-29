import { describe, it, beforeEach, afterEach } from 'node:test'
import { strictEqual } from 'node:assert'

describe('Database Wrapper', () => {
  let db
  beforeEach(() => { db = { connected: true, data: [] } })
  afterEach(() => { db.connected = false })

  for (let i = 0; i < 100; i++) {
    it(`Transaction ${i}`, async () => {
      db.data.push(i)
      strictEqual(db.data[0], i)
    })
  }
})
