import assert from 'node:assert/strict'
import test from 'node:test'
import { creditRunTime } from './creditRunTime.ts'

test('empty balance at positive usage gives zero hours, not unlimited time', () => {
  assert.equal(creditRunTime(0, '1').runRate.totalHours, 0)
  assert.equal(creditRunTime(1800, '1').label, '<1 hour')
  assert.equal(creditRunTime(3600, '1').runRate.totalHours, 1)
  assert.equal(creditRunTime(259200, '1').runRate.totalHours, 72)
})

test('idle and unavailable cost data are distinct', () => {
  assert.equal(creditRunTime(1, '0.0').label, 'No credit usage')
  for (const rate of [
    undefined,
    null,
    '',
    ' ',
    '-1',
    '1x',
    'NaN',
    'Infinity',
    '1e308',
  ]) {
    const result = creditRunTime(1, rate)
    assert.equal(result.label, 'Unavailable')
    assert.equal(result.expenseRates, null)
  }
  for (const balance of [undefined, -1, NaN, Infinity])
    assert.equal(creditRunTime(balance, '1').label, 'Unavailable')
})

test('year and month remainders preserve the original duration', () => {
  for (const days of [
    0, 1, 29, 30, 359, 360, 364, 365, 366, 390, 395, 729, 730,
  ]) {
    const duration = creditRunTime((days * 24 + 7) * 3600, '1').runRate
    assert.equal(
      duration.years * 365 + duration.months * 30 + duration.days,
      days,
    )
    assert.equal(duration.hours, 7)
  }
})
