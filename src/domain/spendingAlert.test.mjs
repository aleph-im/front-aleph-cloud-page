import assert from 'node:assert/strict'
import test from 'node:test'
import { alertCents, dailyRateCents } from './spendingAlert.ts'

const daily = (value) => dailyRateCents(value, 1_000_000)

test('allows USD cents, including an omitted leading zero', () => {
  assert.equal(alertCents('.01'), 1)
  assert.equal(alertCents(' 5.9 '), 590)
  assert.equal(alertCents('999999999.99'), 99999999999)
  assert.equal(alertCents('1'), 100)
})
test('rejects zero, malformed, oversized or sub-cent thresholds', () => {
  for (const text of [
    '',
    ' ',
    '.',
    '0',
    '0.00',
    '1.001',
    '-2',
    '1e2',
    '1x',
    '1,99',
    '1000000000',
    'NaN',
    'Infinity',
  ]) {
    assert.equal(alertCents(text), undefined)
  }
})
test('uses 86400 seconds at the given credit conversion', () => {
  assert.equal(daily('1'), 8)
  assert.equal(daily('100'), 864)
  assert.equal(dailyRateCents('1', 86400), 100)
})
test('one fractional step below a threshold stays below it even near floating point precision', () => {
  assert.equal(daily('3.124999999999999999999999999'), 26)
  assert.equal(daily('3.125'), alertCents('0.27'))
  assert.equal(daily('3.125000000000000000000000001'), 27)
})
test('zero and subcent usage produce a known rate', () => {
  assert.equal(daily('0.000'), 0)
  assert.equal(daily('0.00001'), 0)
})
test('invalid or unrepresentable rates are unavailable', () => {
  for (const value of [
    null,
    undefined,
    '',
    ' ',
    1,
    '0x10',
    '1x',
    'Infinity',
    '-2',
    '1e-9',
    '9'.repeat(30),
    '0'.repeat(101),
  ]) {
    assert.equal(daily(value), undefined)
  }
})
test('a bad conversion factor cannot create a false result', () => {
  for (const factor of [0, -1, 0.1, Infinity, NaN]) {
    assert.equal(dailyRateCents('1', factor), undefined)
  }
})
