// Run with Node 22.18+ or 24+ using node --test src/domain/instanceTier.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import { tierHourlyCredits, updateSpecsStorage } from './instanceTier.ts'

const rate = (credit) => ({ price: { computeUnit: { credit } } })
const group = (model, computeUnits, credit) => ({
  ...rate(credit),
  tiers: [{ model, computeUnits }],
  computeUnit: { vcpus: 1, memoryMib: 6144, diskMib: 61440 },
})

const pricing = {
  instanceGpuStandard: group('RTX 4000 ADA', 3, '43125'),
  instanceGpuPremium: group('A100', 16, '86250'),
  instance: rate('14250'),
  program: rate('11000'),
  programPersistent: rate('55000'),
}
const rtx = { cpu: 3, ram: 18432, storage: 184320 }
const a100 = { cpu: 16, ram: 98304, storage: 983040 }
const quote = (specs, model, rates = pricing) =>
  tierHourlyCredits(rates, specs, 'gpuInstance', true, model)

test('matches standard and premium rates using only the model and tier', () => {
  assert.equal(quote(rtx, 'RTX 4000 ADA'), 129375)
  assert.equal(quote(a100, 'A100'), 1380000)
})

test('charges per compute unit even when each unit provides two CPUs', () => {
  const standard = pricing.instanceGpuStandard
  const rates = {
    ...pricing,
    instanceGpuStandard: {
      ...standard,
      computeUnit: { ...standard.computeUnit, vcpus: 2 },
    },
  }
  assert.equal(quote({ ...rtx, cpu: 6 }, 'RTX 4000 ADA', rates), 129375)
})

test('withholds a quote until pricing and a matching model are available', () => {
  assert.equal(
    tierHourlyCredits(undefined, a100, 'gpuInstance', true, 'A100'),
    undefined,
  )
  assert.equal(quote(a100, undefined), undefined)
  assert.equal(quote(a100, 'unknown'), undefined)
  assert.equal(quote(a100, 'RTX 4000 ADA'), undefined)
})

test('rejects a stale CPU, RAM or disk value for a known GPU model', () => {
  for (const key of ['cpu', 'ram', 'storage']) {
    assert.equal(
      quote({ ...a100, [key]: a100[key] + 1 }, 'A100'),
      undefined,
      key,
    )
  }
})

test('withholds conflicting rates for the same model and tier', () => {
  const rates = { ...pricing, instanceGpuStandard: group('A100', 16, '43125') }
  assert.equal(quote(a100, 'A100', rates), undefined)
})

test('rejects a non-numeric credit rate', () => {
  const rates = { ...pricing, instanceGpuPremium: group('A100', 16, 'invalid') }
  assert.equal(quote(a100, 'A100', rates), undefined)
})

test('keeps CPU instance and both program rates distinct', () => {
  const specs = { cpu: 2, ram: 4096, storage: 40960 }
  assert.equal(tierHourlyCredits(pricing, specs, 'instance', true), 28500)
  assert.equal(tierHourlyCredits(pricing, specs, 'program', true), 110000)
  assert.equal(tierHourlyCredits(pricing, specs, 'program', false), 22000)
})

test('GPU selection keeps the tier disk and availability flags', () => {
  const tier = Object.freeze({ ...rtx, disabled: true, disabledReason: 'busy' })
  for (const persistent of [true, false]) {
    const result = updateSpecsStorage(tier, persistent, 'gpuInstance')
    assert.deepEqual(result, tier)
    assert.equal(result.storage, 180 * 1024)
  }
})

test('ordinary storage defaults to 20 GiB per CPU and uses 2 GiB for transient programs', () => {
  const tier = Object.freeze({ ...rtx, disabled: true })
  assert.deepEqual(updateSpecsStorage(tier), {
    ...rtx,
    storage: 61440,
    disabled: false,
  })
  assert.equal(updateSpecsStorage(tier, true, 'instance').storage, 61440)
  assert.equal(updateSpecsStorage(tier, true, 'program').storage, 61440)
  assert.equal(updateSpecsStorage(tier, false, 'program').storage, 6144)
})
