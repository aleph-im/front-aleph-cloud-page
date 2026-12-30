import { PriceType, type PricingAggregate } from '@/domain/cost'
import type { ReducedCRNSpecs } from '@/domain/node'
import { EntityType } from '@/helpers/constants'
import type { SelectInstanceSpecsProps } from './types'

// Base compute only. Additional volumes and other costs belong to checkout.
export function tierHourlyCredits(
  pricing: PricingAggregate | undefined,
  specs: ReducedCRNSpecs,
  type: SelectInstanceSpecsProps['type'],
  isPersistent: boolean,
  gpuModel?: string,
): number | undefined {
  if (!pricing) return

  if (type === EntityType.GpuInstance) {
    if (!gpuModel) return
    // A compatible device can be in either pricing group. Match the actual
    // model and tier even when the node has no selectedGpu metadata.
    const matches = [
      PriceType.InstanceGpuStandard,
      PriceType.InstanceGpuPremium,
    ].flatMap((group) => {
      const { tiers, computeUnit, price } = pricing[group]
      return tiers
        .filter(
          ({ model, computeUnits }) =>
            model === gpuModel &&
            computeUnits * computeUnit.vcpus === specs.cpu &&
            computeUnits * computeUnit.memoryMib === specs.ram &&
            computeUnits * computeUnit.diskMib === specs.storage,
        )
        .map(
          ({ computeUnits }) => computeUnits * Number(price.computeUnit.credit),
        )
    })
    if (matches.length !== 1 || !Number.isFinite(matches[0])) return
    return matches[0]
  }

  const group =
    type === EntityType.Instance
      ? PriceType.Instance
      : isPersistent
        ? PriceType.ProgramPersistent
        : PriceType.Program
  return specs.cpu * Number(pricing[group].price.computeUnit.credit)
}
