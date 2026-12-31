import { useCallback, useEffect, useState } from 'react'
import { useAppState } from '@/contexts/appState'
import { getApiServer } from '@/helpers/server'
import { loadServiceCosts } from '@/domain/serviceCosts'
import type {
  CostsResource,
  CostsResponse,
  CostsSummary,
} from '@/domain/serviceCosts'

export type {
  CostsResource,
  CostsResponse,
  CostsSummary,
} from '@/domain/serviceCosts'

export type UseServiceCostsReturn = {
  summary?: CostsSummary
  resources: CostsResource[]
  loading: boolean
  error?: Error
  refetch: () => void
}

type CostsResult = Omit<UseServiceCostsReturn, 'refetch'> & {
  address: string
  includeResources: boolean
}

export function useServiceCosts({
  includeResources = false,
}: { includeResources?: boolean } = {}): UseServiceCostsReturn {
  const [state] = useAppState()
  const address = state.connection.account?.address
  const { creditDataRefreshTrigger } = state.ui
  const [revision, setRevision] = useState(0)
  const refetch = useCallback(() => setRevision((n) => n + 1), [])
  const [result, setResult] = useState<CostsResult>()

  useEffect(() => {
    if (!address) {
      setResult(undefined)
      return
    }
    const controller = new AbortController()
    const { signal } = controller
    const api = getApiServer()
    const params = new URLSearchParams({
      address,
      include_details: includeResources ? '1' : '0',
    })

    // Keep a complete breakdown while the same account refreshes. Never
    // reuse an account summary as a detailed result or carry it to a new account.
    setResult((prev) =>
      prev?.address === address && prev.includeResources === includeResources
        ? { ...prev, loading: true, error: undefined }
        : undefined,
    )

    loadServiceCosts(includeResources, async (page): Promise<CostsResponse> => {
      signal.throwIfAborted()
      params.set('page', String(page))
      const response = await fetch(`${api}/api/v0/costs?${params}`, { signal })
      if (!response.ok) throw new Error(`API error: ${response.status}`)
      return response.json()
    }).then(
      (data) => {
        if (!signal.aborted)
          setResult({ address, includeResources, ...data, loading: false })
      },
      (err: unknown) => {
        if (signal.aborted) return
        const error =
          err instanceof Error ? err : new Error('Costs unavailable')
        setResult({
          address,
          includeResources,
          resources: [],
          loading: false,
          error,
        })
      },
    )
    return () => controller.abort()
  }, [address, includeResources, creditDataRefreshTrigger, revision])

  const current =
    address &&
    result?.address === address &&
    result.includeResources === includeResources
      ? result
      : undefined
  return {
    summary: current?.summary,
    resources: current?.resources ?? [],
    loading: current?.loading ?? !!address,
    error: current?.error,
    refetch,
  }
}
