import assert from 'node:assert/strict'
import test from 'node:test'
import { readAccountBalance } from './accountBalance.ts'

const wallet = () => Response.json({ balance: 70, credit_balance: 23 })

test('an explicit zero stream balance overrides the wallet', async () => {
  assert.deepEqual(await readAccountBalance(wallet(), 0), {
    balance: 0,
    creditBalance: 23,
  })
})

test('a positive stream balance keeps the address credits', async () => {
  assert.deepEqual(await readAccountBalance(wallet(), 3), {
    balance: 3,
    creditBalance: 23,
  })
})

test('without a stream result use the address balance', async () => {
  assert.deepEqual(await readAccountBalance(wallet()), {
    balance: 70,
    creditBalance: 23,
  })
  assert.deepEqual(await readAccountBalance(Response.json({ balance: 0 })), {
    balance: 0,
    creditBalance: 0,
  })
})

test('404 remains an empty record and preserves a successful stream lookup', async () => {
  const missing = new Response(null, { status: 404 })
  assert.deepEqual(await readAccountBalance(missing), {
    balance: 0,
    creditBalance: 0,
  })
  assert.equal((await readAccountBalance(missing, 2)).balance, 2)
})

test('HTTP failures are rejected even when their payload looks valid', async () => {
  for (const status of [429, 503]) {
    const response = Response.json(
      { balance: 0, credit_balance: 0 },
      { status },
    )
    await assert.rejects(
      readAccountBalance(response),
      new RegExp(String(status)),
    )
  }
})

test('reject a malformed response instead of displaying zero', async () => {
  for (const data of [
    {},
    { balance: null },
    { balance: 1, credit_balance: 'bad' },
    { balance: 1, credit_balance: 0.5 },
  ]) {
    await assert.rejects(
      readAccountBalance(Response.json(data)),
      /Invalid balance/,
    )
  }
  await assert.rejects(
    readAccountBalance(new Response('bad JSON')),
    SyntaxError,
  )
})
