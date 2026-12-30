import { useCallback, useEffect, useState } from 'react'
import { useAppState } from '@/contexts/appState'
import { getApiServer } from '@/helpers/server'

export type CostsSummary = {
  total_consumed_credits: number
  total_cost_hold: string
  total_cost_stream: string
  total_cost_credit: string
  resource_count: number
}

export type CostsResource = {
  item_hash: string
  owner: string
  payment_type: string
  consumed_credits: number
  cost_hold: string
  cost_stream: string
  cost_credit: string
  detail: Record<string, unknown> | null
}

export type CostsResponse = {
  summary: CostsSummary
  filters: Record<string, unknown>
  resources: CostsResource[] | null
  pagination_page: number | null
  pagination_total: number | null
  pagination_per_page: number | null
  pagination_item: string | null
}

export type UseServiceCostsReturn = {
  summary?: CostsSummary
  resources: CostsResource[]
  loading: boolean
  error?: Error
  refetch: () => void
}

// The summary covers every resource. The list is paginated separately.
async function fetchCosts(
  address: string,
  includeResources: boolean,
  signal: AbortSignal,
): Promise<Pick<UseServiceCostsReturn, 'summary' | 'resources'>> {
  const api = getApiServer()
  const params = new URLSearchParams({
    address,
    include_details: includeResources ? '1' : '0',
  })
  const resources: CostsResource[] = []
  const seen = new Set<string>()
  let summary: CostsSummary | undefined

  for (let page = 1; ; page++) {
    params.set('page', String(page))
    const response = await fetch(`${api}/api/v0/costs?${params}`, { signal })
    if (!response.ok) throw new Error(`API error: ${response.status}`)
    const data: CostsResponse = await response.json()
    summary ??= data.summary
    if (!includeResources) return { summary, resources }

    const total = summary.resource_count
    const rows = data.resources ?? []
    if (
      !Number.isSafeInteger(total) ||
      total < 0 ||
      data.summary.resource_count !== total ||
      data.summary.total_cost_credit !== summary.total_cost_credit ||
      (data.pagination_total != null && data.pagination_total !== total) ||
      (data.pagination_page != null && data.pagination_page !== page) ||
      resources.length + rows.length > total ||
      (rows.length === 0 && resources.length < total)
    ) {
      throw new Error('Incomplete or inconsistent cost data')
    }

    for (const row of rows) {
      if (seen.has(row.item_hash)) throw new Error('Repeated cost item')
      seen.add(row.item_hash)
      resources.push(row)
    }
    if (resources.length === total) return { summary, resources }
  }
}

export function useServiceCosts({
  includeResources = false,
}: { includeResources?: boolean } = {}): UseServiceCostsReturn {
  const [state] = useAppState()
  const address = state.connection.account?.address
  const { creditDataRefreshTrigger } = state.ui
  const [revision, setRevision] = useState(0)
  const refetch = useCallback(() => setRevision((n) => n + 1), [])
  const [result, setResult] = useState<{
    address: string
    resources: CostsResource[]
    summary?: CostsSummary
    error?: Error
  }>()

  useEffect(() => {
    setResult(undefined)
    if (!address) return
    const controller = new AbortController()
    const { signal } = controller
    fetchCosts(address, includeResources, signal).then(
      (data) => {
        if (!signal.aborted) setResult({ address, ...data })
      },
      (err: unknown) => {
        if (signal.aborted) return
        const error =
          err instanceof Error ? err : new Error('Costs unavailable')
        setResult({ address, resources: [], error })
      },
    )
    return () => controller.abort()
  }, [address, includeResources, creditDataRefreshTrigger, revision])

  const current = address && result?.address === address ? result : undefined
  return {
    summary: current?.summary,
    resources: current?.resources ?? [],
    loading: !!address && !current,
    error: current?.error,
    refetch,
  }
}
