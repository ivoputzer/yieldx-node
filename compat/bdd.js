import { AsyncLocalStorage } from 'node:async_hooks'
import { wrap } from '../index.js'

// ALS protects us against async describe() blocks and concurrent imports
const suiteStorage = new AsyncLocalStorage()
let rootSuites = []

const getCtx = () => suiteStorage.getStore()

export const describe = (label, fn) => {
  const parent = getCtx()
  const current = { label, children: [], before: [], after: [] }

  if (parent) parent.children.push(current)
  else rootSuites.push(current)

  // Execute the describe block synchronously inside the ALS context
  suiteStorage.run(current, fn)
}

export const it = (label, fn, opts = {}) => {
  getCtx()?.children.push({ label, fn, opts, type: 'test' })
}

export const beforeEach = (fn) => getCtx()?.before.push(fn)
export const afterEach = (fn) => getCtx()?.after.push(fn)

/**
 * Transforms the AST tree into a yieldx Generator Stream.
 */
function * compileNode (node) {
  if (node.type === 'test') {
    yield [node.label, node.fn, node.opts]
    return
  }

  // It's a suite (describe).
  const childStream = (function * () {
    for (const child of node.children) yield * compileNode(child)
  }())

  // If the suite has hooks, map them natively to our `wrap` utility!
  if (node.before.length || node.after.length) {
    yield [node.label, async function * () {
      yield * wrap(
        childStream,
        async (ctx) => { for (const b of node.before) await b(ctx); return {} },
        async (ctx) => { for (const a of node.after) await a(ctx) }
      )
    }]
  } else {
    // Pure suite (No hooks, maximum speed)
    yield [node.label, async function * () { yield * childStream }]
  }
}

export const popExtractedSuite = () => {
  const extracted = [...rootSuites]
  rootSuites = []
  if (!extracted.length) return null

  return async function * () {
    for (const root of extracted) yield * compileNode(root)
  }
}
