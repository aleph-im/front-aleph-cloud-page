import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CREDITS_PER_USD,
  firstExcessRecipient,
  maxTransferDollars,
  transferCredits,
} from './creditAmount.ts'

const rows = (...amounts) => amounts.map((amount) => ({ amount }))

test('parse whole credits from text and numeric form values', () => {
  assert.equal(transferCredits('.1'), 100000)
  assert.equal(transferCredits('0.000001'), 1)
  assert.equal(transferCredits(0.000001), 1)
  assert.equal(transferCredits('0.01000000'), 10000)
  assert.equal(transferCredits('1.'), CREDITS_PER_USD)
})

test('reject amounts that would round to a different transfer', () => {
  for (const value of [
    '0.0000004',
    '0.0000018',
    '2.0000001',
    '1.00000000000000001',
  ]) {
    assert.equal(transferCredits(value), undefined)
  }
})

test('reject non-positive, malformed and unsafe amounts', () => {
  for (const value of [
    '',
    ' ',
    '.',
    0,
    -1,
    '1e-7',
    '0x10',
    NaN,
    Infinity,
    1e11,
  ]) {
    assert.equal(transferCredits(value), undefined)
  }
})

test('Max subtracts in credits and ignores the field being replaced', () => {
  assert.equal(maxTransferDollars(300000, rows('0.10', '8'), 1), 0.2)
  assert.equal(maxTransferDollars(1, rows(''), 0), 0.000001)
  assert.equal(maxTransferDollars(1, rows('1', ''), 1), 0)
  assert.equal(maxTransferDollars(undefined, rows(''), 0), 0)
  assert.equal(maxTransferDollars(1, rows('-1', ''), 1), 0.000001)
})

test('exact balance passes and the first excess recipient is identified', () => {
  assert.equal(firstExcessRecipient(300000, rows(0.1, 0.2)), -1)
  assert.equal(firstExcessRecipient(300000, rows(0.2, 0.2)), 1)
  assert.equal(firstExcessRecipient(300000, rows(0.300001)), 0)
  assert.equal(firstExcessRecipient(0, rows(0.000001)), 0)
})

test('a range of two-way splits uses every available credit', () => {
  for (let i = 1; i <= 10000; i++) {
    const balance = i * 1039
    const used = i * 41
    const max = maxTransferDollars(balance, rows(used / CREDITS_PER_USD, ''), 1)
    assert.equal(transferCredits(max), balance - used)
  }
})
