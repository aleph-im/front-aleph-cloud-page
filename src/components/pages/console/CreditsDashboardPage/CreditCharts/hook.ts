import { useEffect, useMemo, useState } from 'react'
import { useAppState } from '@/contexts/appState'
import { useAccountEntities } from '@/hooks/common/useAccountEntities'
import { CostsResource } from '@/hooks/common/useServiceCosts'
import { loadCreditActivity, type ActivityPage } from '@/domain/creditActivity'
import { getApiServer } from '@/helpers/server'
import { formatCredits } from '@/helpers/utils'
import { DailyChartData } from './types'

const CHART_GRADIENT_KEYS = ['main0', 'main1', 'info', 'success', 'warning']

export type PieChartEntry = {
  label: string
  displayLabel?: string
  value: number
  gradient?: string
  color?: string
}

export type UseCreditChartsReturn = {
  serviceTypePieData: PieChartEntry[]
  expenseSharePieData: PieChartEntry[]
  dailyChartData: DailyChartData[]
  chartLoading: boolean
  waitingForBalance: boolean
  chartError: boolean
  retryChart: () => void
}

export function useCreditCharts(
  costsResources: CostsResource[],
): UseCreditChartsReturn {
  const [state] = useAppState()
  const { account, creditBalance } = state.connection
  const { instances, gpuInstances, confidentials, volumes, websites } =
    useAccountEntities()

  const address = account?.address
  const [revision, setRevision] = useState(0)
  const [activity, setActivity] = useState<{
    address: string
    balance: number
    revision: number
    points: DailyChartData[]
    error: boolean
  }>()

  // Build a map from item_hash to entity type
  const entityTypeMap = useMemo(() => {
    const map = new Map<string, string>()
    instances.forEach((e) => map.set(e.id, 'Instance'))
    gpuInstances.forEach((e) => map.set(e.id, 'GPU'))
    confidentials.forEach((e) => map.set(e.id, 'Confidential'))
    volumes.forEach((e) => map.set(e.id, 'Volume'))
    websites.forEach((e) => map.set(e.id, 'Website'))
    return map
  }, [instances, gpuInstances, confidentials, volumes, websites])

  // Pie chart: service type distribution
  const serviceTypePieData = useMemo(() => {
    const typeCounts: Record<string, number> = {}

    costsResources.forEach((r) => {
      const type = entityTypeMap.get(r.item_hash) || 'Other'
      typeCounts[type] = (typeCounts[type] || 0) + 1
    })

    return Object.entries(typeCounts).map(([label, value], i) => ({
      label,
      value,
      gradient: CHART_GRADIENT_KEYS[i % CHART_GRADIENT_KEYS.length],
    }))
  }, [costsResources, entityTypeMap])

  // Pie chart: expense share aggregated by resource type
  // Uses daily cost rate (credits/second * 86400) for all resources consistently
  const expenseSharePieData = useMemo(() => {
    const typeCostPerDay: Record<string, number> = {}

    costsResources.forEach((r) => {
      const costPerDay = parseFloat(r.cost_credit) * 3600 * 24
      if (costPerDay <= 0) return

      const type = entityTypeMap.get(r.item_hash) || 'Other'
      typeCostPerDay[type] = (typeCostPerDay[type] || 0) + costPerDay
    })

    const total = Object.values(typeCostPerDay).reduce((s, v) => s + v, 0)
    if (total <= 0) return []

    return Object.entries(typeCostPerDay)
      .sort(([, a], [, b]) => b - a)
      .map(([type, dailyCost], i) => {
        const pct = ((dailyCost / total) * 100).toFixed(1)
        return {
          label: type,
          displayLabel: `${type} - ${formatCredits(dailyCost)}/day (${pct}%)`,
          value: dailyCost,
          gradient: CHART_GRADIENT_KEYS[i % CHART_GRADIENT_KEYS.length],
        }
      })
  }, [costsResources, entityTypeMap])

  useEffect(() => {
    setActivity(undefined)
    if (!address || creditBalance == null) return
    const controller = new AbortController()
    const { signal } = controller
    const api = getApiServer()
    const request = { address, balance: creditBalance, revision }
    const fetchPage = async (
      page: number,
      startDate: number,
    ): Promise<ActivityPage> => {
      signal.throwIfAborted()
      const params = new URLSearchParams({
        pagination: '200',
        page: String(page),
        startDate: String(startDate),
      })
      const response = await fetch(
        `${api}/api/v0/addresses/${address}/credit_history?${params}`,
        { signal },
      )
      // The API returns 404 for an empty history, including out-of-range pages.
      if (page === 1 && response.status === 404)
        return { credit_history: [], pagination_total: 0, pagination_page: 1 }
      if (!response.ok) throw new Error(`History API error: ${response.status}`)
      return response.json()
    }
    loadCreditActivity(creditBalance, fetchPage).then(
      (points) => {
        if (!signal.aborted) setActivity({ ...request, points, error: false })
      },
      () => {
        if (!signal.aborted)
          setActivity({ ...request, points: [], error: true })
      },
    )
    return () => controller.abort()
  }, [address, creditBalance, revision])

  const current =
    activity &&
    activity.address === address &&
    activity.balance === creditBalance &&
    activity.revision === revision
      ? activity
      : undefined

  return {
    serviceTypePieData,
    expenseSharePieData,
    dailyChartData: current?.points ?? [],
    chartLoading: !!address && creditBalance != null && !current,
    waitingForBalance: !!address && creditBalance == null,
    chartError: !!current?.error,
    retryChart: () => setRevision((n) => n + 1),
  }
}
