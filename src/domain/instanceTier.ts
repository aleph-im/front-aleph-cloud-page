import type { EntityType } from '@/helpers/constants'
import type { PricingAggregate } from './cost'
import type { ReducedCRNSpecs } from './node'

type TierType =
  | EntityType.Instance
  | EntityType.GpuInstance
  | EntityType.Program

export type InstanceTier = ReducedCRNSpecs & {
  disabled?: boolean
  disabledReason?: string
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

    // Match the selected model and tier across both pricing groups.
    // The settings compatibility list does not determine the rate.
    const groups = [pricing.instanceGpuStandard, pricing.instanceGpuPremium]
    const matches = groups.flatMap(({ tiers, computeUnit, price }) =>
      tiers
        .filter(
          ({ model, computeUnits }) =>
            model === gpuModel &&
            computeUnits * computeUnit.vcpus === specs.cpu &&
            computeUnits * computeUnit.memoryMib === specs.ram &&
            computeUnits * computeUnit.diskMib === specs.storage,
        )
        .map(
          ({ computeUnits }) => computeUnits * Number(price.computeUnit.credit),
        ),
    )
    if (matches.length !== 1 || !Number.isFinite(matches[0])) return
    return matches[0]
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
