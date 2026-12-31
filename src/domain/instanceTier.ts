import type { EntityType } from '@/helpers/constants'
import type { PriceTypeObject, PricingAggregate } from './cost'
import type { CRNSpecs, ReducedCRNSpecs } from './node'

type TierType =
  | EntityType.Instance
  | EntityType.GpuInstance
  | EntityType.Program

export type InstanceTier = ReducedCRNSpecs & {
  disabled?: boolean
  disabledReason?: string
}

// The same host can appear before GPU selection and for several devices.
// Keep the device that determines the checkout quote in both cache keys.
export function nodeSelectionKey(
  node: Pick<CRNSpecs, 'hash' | 'selectedGpu'>,
): string {
  const gpu = node.selectedGpu
  return gpu
    ? JSON.stringify([node.hash, gpu.model, gpu.device_id, gpu.pci_host])
    : node.hash
}

export type GpuTier = {
  specs: InstanceTier
  hourlyCredits: number | undefined
}

function hourlyCreditsForUnits(
  units: number,
  rate: unknown,
): number | undefined {
  if (typeof rate !== 'number' && (typeof rate !== 'string' || !rate.trim()))
    return
  const price = Number(rate)
  const total = units * price
  if (price < 0 || units < 0 || !Number.isFinite(total)) return
  return total
}

function sameSpecs(a: ReducedCRNSpecs, b: ReducedCRNSpecs): boolean {
  return a.cpu === b.cpu && a.ram === b.ram && a.storage === b.storage
}

// Pricing aggregates are external JSON. A missing price can leave a useful
// resource row, but a missing dimension must never produce NaN in the form.
function tierSpecs(
  unit: PriceTypeObject['computeUnit'],
  units: number,
): InstanceTier | undefined {
  if (!unit || !Number.isSafeInteger(units) || units <= 0) return
  const { vcpus, memoryMib, diskMib } = unit
  if (
    ![vcpus, memoryMib, diskMib].every(
      (n) =>
        Number.isSafeInteger(n) && n > 0 && Number.isSafeInteger(n * units),
    )
  )
    return

  return {
    cpu: units * vcpus,
    ram: units * memoryMib,
    storage: units * diskMib,
    disabled: false,
  }
}

export function tiersForGroup(group: PriceTypeObject): InstanceTier[] {
  if (!Array.isArray(group?.tiers)) return []
  return group.tiers.flatMap(
    (tier) => tierSpecs(group.computeUnit, tier?.computeUnits) ?? [],
  )
}

// Match across both groups. An empty result means an unsupported model,
// whereas undefined means that the catalog could not answer the question.
export function gpuTiersForModel(
  pricing: PricingAggregate,
  gpuModel: string,
): GpuTier[] | undefined {
  const options: GpuTier[] = []
  const groups = [pricing.instanceGpuStandard, pricing.instanceGpuPremium]
  const unidentified: InstanceTier[] = []
  let incomplete = false

  for (const group of groups) {
    if (!Array.isArray(group?.tiers)) {
      incomplete = true
      continue
    }
    for (const tier of group.tiers) {
      if (typeof tier?.model !== 'string' || !tier.model.trim()) {
        const specs = tierSpecs(group.computeUnit, tier?.computeUnits)
        if (specs) unidentified.push(specs)
        else incomplete = true
        continue
      }
      if (tier.model !== gpuModel) continue
      const { computeUnits } = tier
      const specs = tierSpecs(group.computeUnit, computeUnits)
      if (!specs) {
        incomplete = true
        continue
      }
      // pyaleph bills at least the GPU tier and at least the requested
      // vCPUs. A generated tier's RAM already corresponds to computeUnits.
      const hourlyCredits = hourlyCreditsForUnits(
        Math.max(computeUnits, specs.cpu),
        group.price?.computeUnit?.credit,
      )
      const existing = options.find((tier) => sameSpecs(tier.specs, specs))

      // Duplicate listings must agree on the total hourly price. Once a
      // conflict is found, a later duplicate cannot restore a quote.
      if (!existing) {
        options.push({ specs, hourlyCredits })
      } else if (existing.hourlyCredits !== hourlyCredits) {
        existing.hourlyCredits = undefined
      }
    }
  }

  // An unnamed listing with known specs cannot conflict with a different
  // shape. If even its dimensions are unknown, keep withholding all quotes.
  if (incomplete || unidentified.length) {
    if (!options.length) return
    for (const option of options) {
      if (
        incomplete ||
        unidentified.some((specs) => sameSpecs(specs, option.specs))
      ) {
        option.hourlyCredits = undefined
      }
    }
  }
  return options
}

// Base compute only. Additional volumes and other costs belong to checkout.
export function tierHourlyCredits(
  pricing: PricingAggregate | undefined,
  specs: ReducedCRNSpecs,
  type: TierType,
  isPersistent: boolean,
  gpuTiers?: readonly GpuTier[],
): number | undefined {
  if (!pricing) return

  if (type === 'gpuInstance') {
    return gpuTiers?.find((tier) => sameSpecs(tier.specs, specs))?.hourlyCredits
  }

  const group =
    type === 'instance'
      ? pricing.instance
      : isPersistent
        ? pricing.programPersistent
        : pricing.program
  return hourlyCreditsForUnits(specs.cpu, group?.price?.computeUnit?.credit)
}

export function updateSpecsStorage(
  specs: InstanceTier,
  isPersistent = true,
  type?: TierType,
): InstanceTier {
  // GPU tiers already carry the model's disk allowance in MiB.
  if (type === 'gpuInstance') return specs

  const gibPerCpu = isPersistent ? 20 : 2
  return {
    ...specs,
    disabled: false,
    storage: specs.cpu * gibPerCpu * 1024,
  }
}
