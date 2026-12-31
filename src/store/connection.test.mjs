// Run with installed dependencies: node --test src/store/connection.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

// Exercise the real reducer without loading the browser wallet providers.
const source = readFileSync(new URL('./connection.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.CommonJS,
  },
})
const imports = {
  '@/domain/connect': { BlockchainId: { ETH: 'ETH' } },
  '@/helpers/constants': { PaymentMethod: { Hold: 'hold' } },
}
const connection = {}
runInNewContext(outputText, {
  exports: connection,
  require: (id) => {
    assert.ok(Object.hasOwn(imports, id), `Unexpected reducer import: ${id}`)
    return imports[id]
  },
})

const reduce = connection.getConnectionReducer()
const previous = {
  ...connection.initialState,
  balance: 12,
  creditBalance: 3600,
}
function update(fields) {
  return reduce(
    previous,
    new connection.ConnectionUpdateAction({
      account: { address: 'example' },
      provider: 'reown',
      blockchain: previous.blockchain,
      ...fields,
    }),
  )
}

test('connection update accepts explicit zero token and credit balances', () => {
  const next = update({ balance: 0, creditBalance: 0 })
  assert.equal(next.balance, 0)
  assert.equal(next.creditBalance, 0)
})

test('omitted or undefined credits retain the previous balance', () => {
  assert.equal(update({}).creditBalance, 3600)
  assert.equal(update({ creditBalance: undefined }).creditBalance, 3600)
})

test('omitted or undefined tokens retain the previous balance independently', () => {
  assert.equal(update({}).balance, 12)
  assert.equal(update({ balance: undefined }).balance, 12)
  assert.equal(update({ creditBalance: 0 }).balance, 12)
  assert.equal(update({ balance: 0 }).creditBalance, 3600)
})

test('a chain change still clears both balances', () => {
  const next = update({ blockchain: 'other', balance: 0, creditBalance: 0 })
  assert.equal(next.balance, undefined)
  assert.equal(next.creditBalance, undefined)
})
