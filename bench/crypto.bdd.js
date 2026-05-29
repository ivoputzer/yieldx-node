import { describe, it } from 'node:test'
import { pbkdf2Sync } from 'node:crypto'
import { ok } from 'node:assert'

describe('Crypto Suite', () => {
  for (let i = 0; i < 50; i++) {
    it(`Crypto Hash ${i}`, () => {
      const key = pbkdf2Sync('secret', 'salt', 100000, 64, 'sha512')
      ok(key)
    })
  }
})
