// Run npm test with Node 22.18+ (22.x) or 24+.
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  gpuTiersForModel,
  nodeSelectionKey,
  tierHourlyCredits,
  tiersForGroup,
  updateSpecsStorage,
} from './instanceTier.ts'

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
  tierHourlyCredits(
    rates,
    specs,
    'gpuInstance',
    true,
    model ? gpuTiersForModel(rates, model) : undefined,
  )

test('matches standard and premium rates using only the model and tier', () => {
  assert.equal(quote(rtx, 'RTX 4000 ADA'), 129375)
  assert.equal(quote(a100, 'A100'), 1380000)
})

test('matches the checkout vCPU floor when a GPU unit provides two CPUs', () => {
  const standard = pricing.instanceGpuStandard
  const rates = {
    ...pricing,
    instanceGpuStandard: {
      ...standard,
      computeUnit: { ...standard.computeUnit, vcpus: 2 },
    },
  }
  assert.equal(quote({ ...rtx, cpu: 6 }, 'RTX 4000 ADA', rates), 258750)
})

test('withholds a quote until pricing and a matching model are available', () => {
  assert.equal(
    tierHourlyCredits(undefined, a100, 'gpuInstance', true),
    undefined,
  )
  assert.equal(quote(a100, undefined), undefined)
  assert.equal(quote(a100, 'unknown'), undefined)
  assert.equal(quote(a100, 'RTX 4000 ADA'), undefined)
})

test('a partial GPU catalog keeps known specs without guessing the price', () => {
  for (const missing of [
    undefined,
    null,
    {},
    { tiers: {} },
    { tiers: [null] },
  ]) {
    const rates = { ...pricing, instanceGpuPremium: missing }
    assert.deepEqual(gpuTiersForModel(rates, 'RTX 4000 ADA'), [
      { specs: { ...rtx, disabled: false }, hourlyCredits: undefined },
    ])
    assert.equal(gpuTiersForModel(rates, 'A100'), undefined)
  }
  assert.deepEqual(gpuTiersForModel(pricing, 'unknown'), [])
})

test('missing nested rates never price CPU, program or GPU rows', () => {
  for (const price of [null, {}, { computeUnit: null }]) {
    const gpu = { ...pricing.instanceGpuStandard, price }
    assert.equal(
      quote(rtx, 'RTX 4000 ADA', { ...pricing, instanceGpuStandard: gpu }),
      undefined,
    )
    for (const group of [undefined, { price }]) {
      const partial = {
        instance: group,
        program: group,
        programPersistent: group,
      }
      assert.equal(tierHourlyCredits(partial, rtx, 'instance', true), undefined)
      assert.equal(tierHourlyCredits(partial, rtx, 'program', true), undefined)
      assert.equal(tierHourlyCredits(partial, rtx, 'program', false), undefined)
    }
  }
})

test('skip invalid resources and preserve valid rows without a price', () => {
  for (const group of [undefined, { tiers: {} }, { tiers: [null] }]) {
    assert.deepEqual(tiersForGroup(group), [])
  }
  const standard = pricing.instanceGpuStandard
  for (const computeUnit of [
    null,
    {},
    { ...standard.computeUnit, diskMib: -1 },
  ]) {
    const bad = { ...standard, computeUnit }
    assert.deepEqual(tiersForGroup(bad), [])
    assert.equal(
      gpuTiersForModel(
        { ...pricing, instanceGpuStandard: bad },
        'RTX 4000 ADA',
      ),
      undefined,
    )
  }
  const tiers = [
    null,
    { computeUnits: 0 },
    { computeUnits: '3' },
    { computeUnits: 3 },
  ]
  assert.deepEqual(
    tiersForGroup({ tiers, computeUnit: standard.computeUnit }),
    [{ ...rtx, disabled: false }],
  )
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

test('changing GPUs on the same node invalidates a cached selection', () => {
  const node = { hash: 'one-host' }
  const gpu = { model: 'RTX 3090', device_id: '10de:2204', pci_host: '01:00.0' }
  const key = (device) => nodeSelectionKey({ ...node, selectedGpu: device })
  assert.equal(nodeSelectionKey(node), node.hash)
  assert.notEqual(key(gpu), nodeSelectionKey(node))
  assert.equal(key(gpu), key({ ...gpu }))
  assert.notEqual(key(gpu), key({ ...gpu, model: 'another model' }))
  assert.notEqual(key(gpu), key({ ...gpu, device_id: '10de:2203' }))
  assert.notEqual(key(gpu), key({ ...gpu, pci_host: '02:00.0' }))
})

test('equal duplicate listings give one selectable tier and one quote', () => {
  const standard = group('A100', 16, '86250.00')
  standard.tiers.push({ model: 'A100', computeUnits: 16 })
  const rates = { ...pricing, instanceGpuStandard: standard }
  assert.deepEqual(gpuTiersForModel(rates, 'A100'), [
    { specs: { ...a100, disabled: false }, hourlyCredits: 1380000 },
  ])
  assert.equal(quote(a100, 'A100', rates), 1380000)
})

test('compares hourly totals even when the unit sizes differ', () => {
  const standard = group('A100', 8, '86250')
  standard.computeUnit = { vcpus: 2, memoryMib: 12288, diskMib: 122880 }
  const rates = { ...pricing, instanceGpuStandard: standard }
  assert.equal(quote(a100, 'A100', rates), 1380000)
  standard.price.computeUnit.credit = '172500'
  assert.equal(quote(a100, 'A100', rates), undefined)
})

test('keeps different resource tiers for the same model separate', () => {
  const standard = group('fixture', 3, '43125')
  standard.tiers.push({ model: 'fixture', computeUnits: 16 })
  const rates = { ...pricing, instanceGpuStandard: standard }
  assert.equal(gpuTiersForModel(rates, 'fixture').length, 2)
  assert.equal(quote(rtx, 'fixture', rates), 129375)
  assert.equal(quote(a100, 'fixture', rates), 690000)
})

test('withholds conflicting rates for the same model and tier', () => {
  const premium = group('A100', 16, '86250')
  premium.tiers.push({ model: 'A100', computeUnits: 16 })
  const rates = {
    ...pricing,
    instanceGpuStandard: group('A100', 16, '43125'),
    instanceGpuPremium: premium,
  }
  assert.equal(gpuTiersForModel(rates, 'A100').length, 1)
  assert.equal(quote(a100, 'A100', rates), undefined)
})

test('a malformed rate cannot be masked by a valid duplicate', () => {
  for (const rate of ['invalid', ' ', '-1', 'Infinity']) {
    const invalid = group('A100', 16, rate)
    const valid = pricing.instanceGpuPremium
    for (const [standard, premium] of [
      [invalid, valid],
      [valid, invalid],
    ]) {
      const rates = {
        ...pricing,
        instanceGpuStandard: standard,
        instanceGpuPremium: premium,
      }
      assert.equal(quote(a100, 'A100', rates), undefined)
    }
    assert.equal(
      quote(a100, 'A100', { ...pricing, instanceGpuPremium: invalid }),
      undefined,
    )
  }
})

test('keeps CPU instance and both program rates distinct', () => {
  const specs = { cpu: 2, ram: 4096, storage: 40960 }
  assert.equal(tierHourlyCredits(pricing, specs, 'instance', true), 28500)
  assert.equal(tierHourlyCredits(pricing, specs, 'program', true), 110000)
  assert.equal(tierHourlyCredits(pricing, specs, 'program', false), 22000)
})

test('invalid CPU and program prices never appear as free tiers', () => {
  const specs = { cpu: 2, ram: 4096, storage: 40960 }
  for (const value of [
    '',
    ' ',
    undefined,
    null,
    true,
    {},
    '-1',
    'Infinity',
    'invalid',
    '1e308',
  ]) {
    const group = rate(value)
    const rates = { instance: group, program: group, programPersistent: group }
    assert.equal(tierHourlyCredits(rates, specs, 'instance', true), undefined)
    assert.equal(tierHourlyCredits(rates, specs, 'program', false), undefined)
    assert.equal(tierHourlyCredits(rates, specs, 'program', true), undefined)
  }
  assert.equal(
    tierHourlyCredits({ instance: rate('0') }, specs, 'instance', true),
    0,
  )
})

test('accepts explicit numeric zero but rejects invalid GPU rates', () => {
  for (const val of [0, '0', '0.00']) {
    const rates = {
      ...pricing,
      instanceGpuStandard: group('RTX 4000 ADA', 3, val),
    }
    assert.equal(quote(rtx, 'RTX 4000 ADA', rates), 0)
  }
  for (const val of [null, false, {}, [], '']) {
    const rates = {
      ...pricing,
      instanceGpuStandard: group('RTX 4000 ADA', 3, val),
    }
    assert.equal(quote(rtx, 'RTX 4000 ADA', rates), undefined)
  }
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

test('an unidentified GPU only hides a potentially conflicting quote', () => {
  const valid = group('fixture', 3, '43125')
  valid.tiers.push({ model: 'fixture', computeUnits: 16 })
  const unknown = group('   ', 3, '86250')
  for (const [standard, premium] of [
    [valid, unknown],
    [unknown, valid],
  ]) {
    const rates = { instanceGpuStandard: standard, instanceGpuPremium: premium }
    assert.equal(quote(rtx, 'fixture', rates), undefined)
    assert.equal(quote(a100, 'fixture', rates), 690000)
    assert.equal(gpuTiersForModel(rates, 'unlisted'), undefined)
  }
})

test('an unknown GPU with invalid dimensions still blocks all quotes', () => {
  const unknown = group('', 0, '86250')
  assert.equal(
    quote(a100, 'A100', { ...pricing, instanceGpuStandard: unknown }),
    undefined,
  )
})
