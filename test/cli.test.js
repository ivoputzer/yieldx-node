import { match } from 'node:assert'
import { execFile as execFileCb } from 'node:child_process'
import { promisify } from 'node:util'

const execFile = promisify(execFileCb)

export default async function * suite () {
  yield ['CLI & Worker Pool (-p)', function * () {
    yield ['Distributes multiple files across parallel worker threads (-p 2)', async () => {
      const { stdout } = await execFile(
        process.execPath,
        ['bin/yieldx.js', '-p', '2', 'test/dsl.test.js', 'test/util.test.js', 'test/wrap.test.js']
      )
      match(stdout, /Igniting 2 Cores/)
      match(stdout, /ℹ tests 10/)
      match(stdout, /ℹ pass 10/)
      match(stdout, /ℹ fail 0/)
    }]
  }]
}
