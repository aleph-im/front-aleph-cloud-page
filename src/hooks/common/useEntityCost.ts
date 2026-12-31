import { useEffect, useState, useMemo } from 'react'
import { useStableValue } from './useStableValue'
import { InstanceCostProps } from '@/domain/instance'
import { ProgramCostProps } from '@/domain/program'
import { VolumeCostProps } from '@/domain/volume'
import { EntityType, PaymentMethod } from '@/helpers/constants'
import { WebsiteCostProps } from '@/domain/website'
import { useVolumeManager } from './useManager/useVolumeManager'
import { useProgramManager } from './useManager/useProgramManager'
import { useInstanceManager } from './useManager/useInstanceManager'
import { CostSummary } from '@/domain/cost'
import { useWebsiteManager } from './useManager/useWebsiteManager'
import { GpuInstanceCostProps } from '@/domain/gpuInstance'
import { useGpuInstanceManager } from './useManager/useGpuInstanceManager'
import { useDebounceState } from '@aleph-front/core'

export type UseVolumeCostProps = {
  entityType: EntityType.Volume
  props: VolumeCostProps
}

export type UseGpuInstanceCostProps = {
  entityType: EntityType.GpuInstance
  props: GpuInstanceCostProps
}

export type UseInstanceCostProps = {
  entityType: EntityType.Instance
  props: InstanceCostProps
}

export type UseProgramCostProps = {
  entityType: EntityType.Program
  props: ProgramCostProps
}

export type UseWebsiteCostProps = {
  entityType: EntityType.Website
  props: WebsiteCostProps
}

export type UseEntityCostProps =
  | UseVolumeCostProps
  | UseInstanceCostProps
  | UseGpuInstanceCostProps
  | UseProgramCostProps
  | UseWebsiteCostProps

export type UseEntityCostReturn = {
  cost: CostSummary
  loading: boolean
  error: string | null
}

export function useEntityCost(props: UseEntityCostProps): UseEntityCostReturn {
  // Use useMemo to prevent the object from being recreated on every render
  const emptyCost = useMemo(
    () => ({
      paymentMethod: PaymentMethod.Credit,
      cost: Number.POSITIVE_INFINITY,
      lines: [],
    }),
    [],
  )

  const volumeManager = useVolumeManager()
  const instanceManager = useInstanceManager()
  const gpuInstanceManager = useGpuInstanceManager()
  const programManager = useProgramManager()
  const websiteManager = useWebsiteManager()

  // Create a string representation of the props for change detection only
  // Custom replacer to handle File objects which JSON.stringify ignores
  const propsString = useMemo(
    () =>
      JSON.stringify(props, (key, value) => {
        if (value instanceof File) {
          return `__FILE__${value.name}__${value.size}__${value.lastModified}`
        }
        return value
      }),
    [props],
  )

  // Debounce the string representation with a 1000ms (1 second) delay
  const debouncedPropsString = useDebounceState(propsString, 1000)

  // Keep File instances intact and avoid refetching on equivalent renders.
  const stableProps = useStableValue(props, propsString)

  // A new selection invalidates the previous quote immediately, even during
  // debounce. The function identity also distinguishes A -> B -> A requests.
  const request = useMemo(() => {
    if (propsString !== debouncedPropsString) return
    const { entityType, props } = stableProps
    switch (entityType) {
      case EntityType.Volume:
        return () => volumeManager?.getCost(props)
      case EntityType.Instance:
        return () => instanceManager?.getCost(props)
      case EntityType.GpuInstance:
        return () => gpuInstanceManager?.getCost(props)
      case EntityType.Program:
        return () => programManager?.getCost(props)
      case EntityType.Website:
        return () => websiteManager?.getCost(props)
    }
  }, [
    stableProps,
    propsString,
    debouncedPropsString,
    volumeManager,
    instanceManager,
    gpuInstanceManager,
    programManager,
    websiteManager,
  ])

  type QuoteRequest = NonNullable<typeof request>
  const [quote, setQuote] = useState<{
    request: QuoteRequest
    cost: CostSummary
    error: string | null
  }>()

  useEffect(() => {
    if (!request) return
    let active = true

    async function load(request: QuoteRequest) {
      try {
        const cost = (await request()) ?? emptyCost
        if (active) setQuote({ request, cost, error: null })
      } catch (e) {
        if (!active) return
        console.error('Error fetching entity cost:', e)

        // Extract user-friendly error message from ZodError or other errors
        let errorMessage = 'Unable to calculate cost'

        if (e && typeof e === 'object' && 'issues' in e) {
          // ZodError - extract the first validation message
          const issues = (e as any).issues
          if (Array.isArray(issues) && issues.length > 0) {
            errorMessage = issues[0].message
          }
        } else if (e instanceof Error) {
          errorMessage = e.message
        } else if (typeof e === 'string') {
          errorMessage = e
        }

        setQuote({ request, cost: emptyCost, error: errorMessage })
      }
    }

    load(request)
    return () => {
      active = false
    }
  }, [request, emptyCost])

  if (!quote || quote.request !== request)
    return { cost: emptyCost, loading: true, error: null }

  return { cost: quote.cost, loading: false, error: quote.error }
}
