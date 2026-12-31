// Run on Node 22.18 (22.x) or 24+ with node --test src/domain/serviceCosts.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import { loadServiceCosts } from './serviceCosts.ts'

function response(n, page) {
  const start = (page - 1) * 100
  return {
    summary: {
      resource_count: n,
      total_cost_credit: String(n),
      total_consumed_credits: 200 + page,
    },
    pagination_total: n,
    pagination_page: page,
    pagination_per_page: 100,
    resources: Array.from({ length: Math.min(100, n - start) }, (_, i) => ({
      item_hash: String(start + i),
      cost_credit: '1',
      consumed_credits: 0,
    })),
  }
}

for (const count of [0, 99, 100, 101, 201]) {
  test(`loads exactly ${count} resources`, async () => {
    let calls = 0
    const data = await loadServiceCosts(true, async (page) => {
      assert.equal(page, ++calls)
      return response(count, page)
    })
    assert.equal(calls, Math.max(1, Math.ceil(count / 100)))
    assert.equal(data.resources.length, count)
    assert.equal(data.summary.total_consumed_credits, 200 + calls)
  })
}

test('summary only never requests a second page', async () => {
  const result = await loadServiceCosts(false, async (page) => {
    assert.equal(page, 1)
    return { ...response(201, page), resources: null }
  })
  assert.equal(result.summary.resource_count, 201)
  assert.deepEqual(result.resources, [])
})

test('allows equivalent decimal rates and advancing consumption', async () => {
  const data = await loadServiceCosts(true, async (page) => {
    const value = response(101, page)
    if (page === 2) value.summary.total_cost_credit = '101.000000000000000000'
    return value
  })
  assert.equal(data.summary.total_consumed_credits, 202)
  assert.equal(data.resources.length, 101)
})

test('summary-only mode rejects missing consumption instead of showing zero', async () => {
  const data = response(0, 1)
  delete data.summary.total_consumed_credits
  await assert.rejects(
    loadServiceCosts(false, async () => data),
    /consumed credits/,
  )
})

for (const [label, corrupt] of [
  [
    'missing resource consumption',
    (d) => {
      delete d.resources[0].consumed_credits
    },
  ],
  [
    'negative resource consumption',
    (d) => {
      d.resources[0].consumed_credits = -1
    },
  ],
  [
    'invalid account consumption',
    (d) => {
      d.summary.total_consumed_credits = 1.5
    },
  ],
  [
    'empty page',
    (d) => {
      d.resources = []
    },
  ],
  [
    'duplicate',
    (d) => {
      d.resources[0].item_hash = '0'
    },
  ],
  ['overflow', (d) => d.resources.push({ item_hash: '101', cost_credit: '1' })],
  [
    'changed count',
    (d) => {
      d.summary.resource_count++
    },
  ],
  [
    'changed pagination total',
    (d) => {
      d.pagination_total++
    },
  ],
  [
    'wrong page',
    (d) => {
      d.pagination_page--
    },
  ],
  [
    'changed rate at decimal place 18',
    (d) => {
      d.summary.total_cost_credit = '101.000000000000000001'
    },
  ],
  [
    'blank rate',
    (d) => {
      d.resources[0].cost_credit = ' '
    },
  ],
  [
    'invalid rate',
    (d) => {
      d.resources[0].cost_credit = 'NaN'
    },
  ],
]) {
  test(`does not return a partial result for ${label}`, async () => {
    let calls = 0
    await assert.rejects(
      loadServiceCosts(true, async (page) => {
        calls++
        const data = response(101, page)
        if (page === 2) corrupt(data)
        return data
      }),
      /cost|rate/,
    )
    assert.equal(calls, 2)
  })
}

test('failed page propagates and a fresh attempt starts from page one', async () => {
  const calls = []
  const getPage = async (page) => {
    calls.push(page)
    if (calls.length === 2) throw new Error('offline')
    return response(101, page)
  }
  await assert.rejects(loadServiceCosts(true, getPage), /offline/)
  const data = await loadServiceCosts(true, getPage)
  assert.equal(data.resources.length, 101)
  assert.deepEqual(calls, [1, 2, 1, 2])
})
