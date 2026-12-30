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

export type GpuTier = {
  specs: InstanceTier
  hourlyCredits: number | undefined
}

function hourlyCreditsForUnits(units: number, rate: unknown) {
  if (typeof rate !== 'number' && (typeof rate !== 'string' || !rate.trim()))
    return
  const price = Number(rate)
  const total = units * price
  if (price < 0 || units < 0 || !Number.isFinite(total)) return
  return total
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
      // pyaleph bills at least the GPU tier and at least the requested
      // vCPUs. A generated tier's RAM already corresponds to computeUnits.
      const hourlyCredits = hourlyCreditsForUnits(
        Math.max(computeUnits, specs.cpu),
        price.computeUnit.credit,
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
  return hourlyCreditsForUnits(specs.cpu, group.price.computeUnit.credit)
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
