import { ReducedCRNSpecs } from '@/domain/node'
import { useMemo } from 'react'
import useFetchPricingAggregate from './useFetchPricingAggregate'
import { EntityType } from '@/helpers/constants'
import Err from '@/helpers/errors'
import type { PricingAggregate } from '@/domain/cost'
import { type GpuTier, gpuTiersForModel } from '@/domain/instanceTier'

export type Tier = ReducedCRNSpecs & {
  disabled?: boolean
}

export type UseDefaultTiersProps = {
  type: EntityType.Instance | EntityType.Program | EntityType.GpuInstance
  gpuModel?: string
}

export type UseDefaultTiersReturn = {
  defaultTiers: Tier[]
  pricingAggregate?: PricingAggregate
  gpuTiers?: GpuTier[]
}

export const DEFAULT_TIERS: {
  program: Tier[]
  instance: Tier[]
  gpuInstance: Tier[]
} = {
  program: [{ cpu: 1, ram: 2048, storage: 20480, disabled: false }],
  instance: [{ cpu: 1, ram: 2048, storage: 20480, disabled: false }],
  gpuInstance: [{ cpu: 3, ram: 3 * 6144, storage: 3 * 61440, disabled: false }],
}

export function useDefaultTiers(
  props: UseDefaultTiersProps,
): UseDefaultTiersReturn {
  const { type, gpuModel } = props

  const { loading: loadingPricingAggregate, pricingAggregate } =
    useFetchPricingAggregate()

  return useMemo(() => {
    if (loadingPricingAggregate || !pricingAggregate) {
      return { defaultTiers: DEFAULT_TIERS[type] }
    }

    if (type === EntityType.GpuInstance) {
      if (!gpuModel) return { defaultTiers: DEFAULT_TIERS[type] }

      const gpuTiers = gpuTiersForModel(pricingAggregate, gpuModel)
      if (!gpuTiers.length) throw Err.UnsuportedGPUModel(gpuModel)

      return {
        defaultTiers: gpuTiers.map(({ specs }) => specs),
        pricingAggregate,
        gpuTiers,
      }
    }

    const { computeUnit, tiers } = pricingAggregate[type]
    return {
      defaultTiers: tiers.map(({ computeUnits }) => ({
        cpu: computeUnit.vcpus * computeUnits,
        ram: computeUnit.memoryMib * computeUnits,
        storage: computeUnit.diskMib * computeUnits,
        disabled: false,
      })),
      pricingAggregate,
    }
  }, [loadingPricingAggregate, pricingAggregate, type, gpuModel])
}
