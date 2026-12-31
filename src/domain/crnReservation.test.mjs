// Run with node --test src/domain/crnReservation.test.mjs on Node 22.18 or 24+.
import test from 'node:test'
import assert from 'node:assert/strict'
import { requestReservation } from './crnReservation.ts'

const url = 'https://example.invalid/control/reserve_resources'
const options = { method: 'POST', headers: { test: 'example' }, body: '{}' }
const capacity = 'This CRN cannot reserve the requested resources at this time.'
const success = '{"status":"reserved"}'

test('preserves the reservation request and requires positive confirmation', async (t) => {
  const fn = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(success),
  )
  assert.deepEqual(await requestReservation(url, options), { reserved: true })
  assert.equal(fn.mock.callCount(), 1)
  const [target, { signal, ...init }] = fn.mock.calls[0].arguments
  assert.equal(target, url)
  assert.deepEqual(init, options)
  assert.equal(signal.aborted, false)
})

test('the agent capacity response permits trying another node', async (t) => {
  t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(capacity + '\n', { status: 503 }),
  )
  const result = await requestReservation(url, options)
  assert.equal(result.reserved, false)
  assert.equal(result.insufficientCapacity, true)
})

for (const [status, body] of [
  [503, 'Bad gateway'],
  [401, success],
  [400, capacity],
  [200, 'null'],
  [200, '{"status":"error"}'],
  [200, '<html>Unavailable</html>'],
  [200, ''],
]) {
  test(`HTTP ${status} with ${JSON.stringify(body)} cannot confirm or redirect a reservation`, async (t) => {
    t.mock.method(
      globalThis,
      'fetch',
      async () => new Response(body, { status }),
    )
    const result = await requestReservation(url, options)
    assert.equal(result.reserved, false)
    assert.ok(result.error)
    assert.ok(!result.insufficientCapacity)
  })
}

test('an offline request is not a capacity refusal', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('offline')
  })
  const result = await requestReservation(url, options)
  assert.equal(result.reserved, false)
  assert.ok(!result.insufficientCapacity)
})

for (const phase of ['headers', 'body']) {
  test(`aborts a stalled response while waiting for ${phase}`, async (t) => {
    t.mock.method(globalThis, 'fetch', async (_, { signal }) => {
      const stall = () =>
        new Promise((_, reject) =>
          signal.addEventListener('abort', () => reject(signal.reason)),
        )
      return phase === 'headers' ? stall() : { text: stall }
    })
    const result = await requestReservation(url, options, 5)
    assert.equal(result.reserved, false)
    assert.match(result.error, /timed out/)
    assert.ok(!result.insufficientCapacity)
  })
}
