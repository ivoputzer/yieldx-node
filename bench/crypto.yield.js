import { pbkdf2Sync } from 'node:crypto'
import { ok } from 'node:assert'

export default async function * () {
  for (let i = 0; i < 50; i++) {
    yield [`Crypto Hash ${i}`, () => {
      const key = pbkdf2Sync('secret', 'salt', 100000, 64, 'sha512')
      ok(key)
    }]
  }
}
