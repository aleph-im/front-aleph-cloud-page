import assert from 'node:assert/strict'
import test from 'node:test'
import { compareGpuQuotes } from './gpuComparison.ts'

test('30 days uses the same 720 hours for both instances', () => {
  assert.deepEqual(compareGpuQuotes(0.75, '1.25', '720'), {
    alephTotal: 540,
    otherTotal: 900,
  })
})

test('short runs retain fractional dollar precision and allow cheaper alternatives', () => {
  assert.deepEqual(compareGpuQuotes(0.000023, '.000001', '1'), {
    alephTotal: 0.000023,
    otherTotal: 0.000001,
  })
})

test('do not compare a missing or invalid checkout estimate', () => {
  for (const rate of [undefined, 0, -1, NaN, Infinity, Number.MAX_VALUE]) {
    assert.ok(compareGpuQuotes(rate, '1', '1').message)
  }
})

test('reject malformed or oversized provider quotes', () => {
  for (const price of [
    '',
    ' ',
    '0',
    '-1',
    '2,20',
    '1e5',
    '3 USD',
    'Infinity',
    '.0000001',
    '9'.repeat(100),
  ]) {
    assert.ok(compareGpuQuotes(1, price, '1').message)
  }
})

test('allow up to a leap year of whole hours', () => {
  assert.equal(compareGpuQuotes(1, '2', '8784').otherTotal, 17568)
  for (const hours of ['', '0', '0.5', '-1', '1e2', '8785']) {
    assert.ok(compareGpuQuotes(1, '2', hours).message)
  }
})
