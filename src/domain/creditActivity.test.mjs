// Run with node --test src/domain/creditActivity.test.mjs on Node 22.18 (22.x) or 24+.
import assert from 'node:assert/strict'
import test from 'node:test'
import { loadCreditActivity } from './creditActivity.ts'

const today = new Date('2026-03-30T08:00:00Z')
const entry = (id, method, amount, time = today.toISOString()) => ({
  credit_ref: 'sample',
  credit_index: id,
  payment_method: method,
  amount,
  message_timestamp: time,
})
const page = (number, total, rows) => ({
  credit_history: rows,
  pagination_total: total,
  pagination_page: number,
})
const cost = entry(0, 'credit_expense', -100)
const transfer = entry(1, 'credit_transfer', -900)

test('a transfer changes the balance without inflating recorded service expenses', async () => {
  const data = await loadCreditActivity(
    500,
    async () => page(1, 2, [transfer, cost]),
    today,
  )
  assert.equal(data.length, 30)
  assert.deepEqual(data.at(-1), {
    date: '2026-03-30',
    expenses: 100,
    balance: 500,
  })
  assert.equal(data.at(-2).balance, 1500)
})

test('incoming and unclassified credits affect net movement, not spending', async () => {
  const history = [
    entry(1, 'token_transfer', 500),
    entry(2, null, -50),
    entry(3, 'credit_expense', -12),
  ]
  const data = await loadCreditActivity(
    600,
    async () => page(1, 3, history),
    today,
  )
  assert.equal(data.at(-1).expenses, 12)
  assert.equal(data.at(-2).balance, 162)
})

test('fetches the exact page count, uses UTC dates and accepts a zero balance', async () => {
  const calls = []
  const data = await loadCreditActivity(
    0,
    async (n, since) => {
      assert.equal(
        new Date(since * 1000).toISOString(),
        '2026-03-01T00:00:00.000Z',
      )
      calls.push(n)
      return n === 1
        ? page(1, 2, [cost])
        : page(2, 2, [
            entry(7, 'credit_expense', -6, '2026-03-02T00:15:00+01:00'),
          ])
    },
    today,
  )
  assert.deepEqual(calls, [1, 2])
  assert.equal(data.at(-1).balance, 0)
  assert.equal(data[0].expenses, 6)
  assert.equal(data[0].balance, 100)
})

test('an empty history does not invent a month of flat balances', async () => {
  assert.deepEqual(
    await loadCreditActivity(50, async () => page(1, 0, []), today),
    [],
  )
})

for (const [name, second] of [
  ['invalid reference', page(2, 2, [{ ...transfer, credit_ref: ' ' }])],
  [
    'unsafe daily total',
    page(2, 2, [{ ...transfer, amount: -Number.MAX_SAFE_INTEGER }]),
  ],
  ['duplicate', page(2, 2, [cost])],
  ['page out of sequence', page(1, 2, [transfer])],
  ['incomplete', page(2, 2, [])],
  ['changed total', page(2, 3, [transfer])],
  ['invalid date', page(2, 2, [{ ...transfer, message_timestamp: 'invalid' }])],
  ['malformed amount', page(2, 2, [{ ...transfer, amount: '123' }])],
])
  test(`rejects ${name} rather than showing a partial month`, async () => {
    await assert.rejects(
      loadCreditActivity(
        20,
        async (n) => (n === 1 ? page(1, 2, [cost]) : second),
        today,
      ),
      /history/,
    )
  })

test('a failure after page one can be retried without retaining partial charges', async () => {
  const fetchPage = async (n) =>
    n === 1 ? page(1, 2, [cost]) : page(2, 2, [transfer])
  await assert.rejects(
    loadCreditActivity(
      500,
      async (n) => {
        if (n === 2) throw new Error('offline')
        return fetchPage(n)
      },
      today,
    ),
    /offline/,
  )
  const data = await loadCreditActivity(500, fetchPage, today)
  assert.equal(data.at(-1).expenses, 100)
  assert.equal(data.at(-2).balance, 1500)
})
