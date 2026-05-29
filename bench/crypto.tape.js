import test from 'node:test'
import { pbkdf2Sync } from 'node:crypto'
import { ok } from 'node:assert'

test('Crypto Suite', async (t) => {
  for (let i = 0; i < 50; i++) {
    await t.test(`Crypto Hash ${i}`, () => {
      const key = pbkdf2Sync('secret', 'salt', 100000, 64, 'sha512')
      ok(key)
    })
  }
})
