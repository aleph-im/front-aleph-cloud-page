import { useCallback, useMemo, useState } from 'react'
import type { TableProps } from '@aleph-front/core'
import type { SpecsDetail } from './types'

type HandleSort = NonNullable<TableProps<SpecsDetail>['onSort']>
type SortRows = (rows: SpecsDetail[]) => SpecsDetail[]

export const priceSortValue = (row: SpecsDetail): number => row.price ?? 0

export function useTierSort(data: SpecsDetail[]): {
  sortedData: SpecsDetail[]
  handleSort: HandleSort
} {
  const [sortRows, setSortRows] = useState<SortRows>()
  const handleSort = useCallback<HandleSort>((sort, column) => {
    const apply: SortRows = (rows) => {
      // Core Table 1.35.4 passes the original column to onSort. This relies
      // on sortBy retaining its identity even if the header is renamed.
      if (column?.sortBy !== priceSortValue) return sort(rows) ?? rows
      const quoted = rows.filter((row) => row.price !== undefined)
      const missing = rows.filter((row) => row.price === undefined)
      return [...(sort(quoted) ?? quoted), ...missing]
    }
    setSortRows(() => apply)
  }, [])

  const sortedData = useMemo(() => sortRows?.(data) ?? data, [data, sortRows])
  return { sortedData, handleSort }
}
