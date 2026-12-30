import type { EntityType } from '@/helpers/constants'
import type { PricingAggregate } from './cost'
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
export function nodeSelectionKey(node: Pick<CRNSpecs, 'hash' | 'selectedGpu'>) {
  const gpu = node.selectedGpu
  return gpu
    ? JSON.stringify([node.hash, gpu.model, gpu.device_id, gpu.pci_host])
    : node.hash
}

type GpuTier = {
  specs: InstanceTier
  hourlyCredits: number | undefined
}

function sameSpecs(a: ReducedCRNSpecs, b: ReducedCRNSpecs) {
  return a.cpu === b.cpu && a.ram === b.ram && a.storage === b.storage
}

// The settings compatibility list does not determine the rate. Group the
// selected model by its actual resources across both pricing groups.
export function gpuTiersForModel(
  pricing: PricingAggregate,
  gpuModel: string,
): GpuTier[] {
  const options: GpuTier[] = []
  const groups = [pricing.instanceGpuStandard, pricing.instanceGpuPremium]

  for (const { tiers, computeUnit, price } of groups) {
    for (const { model, computeUnits } of tiers) {
      if (model !== gpuModel) continue

      const specs = {
        cpu: computeUnits * computeUnit.vcpus,
        ram: computeUnits * computeUnit.memoryMib,
        storage: computeUnits * computeUnit.diskMib,
        disabled: false,
      }
      const rate = String(price.computeUnit.credit ?? '').trim()
      const total = computeUnits * Number(rate)
      const hourlyCredits =
        rate && Number.isFinite(total) && total >= 0 ? total : undefined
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

  return options
}

// Base compute only. Additional volumes and other costs belong to checkout.
export function tierHourlyCredits(
  pricing: PricingAggregate | undefined,
  specs: ReducedCRNSpecs,
  type: TierType,
  isPersistent: boolean,
  gpuModel?: string,
): number | undefined {
  if (!pricing) return

  if (type === 'gpuInstance') {
    if (!gpuModel) return

    return gpuTiersForModel(pricing, gpuModel).find((tier) =>
      sameSpecs(tier.specs, specs),
    )?.hourlyCredits
  }

  const group =
    type === 'instance'
      ? pricing.instance
      : isPersistent
        ? pricing.programPersistent
        : pricing.program
  return specs.cpu * Number(group.price.computeUnit.credit)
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
