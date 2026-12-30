import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement, useState } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { priceSortValue, useTierSort } from './useTierSort.ts'

const tiers = [
  { cpu: 1, price: undefined },
  { cpu: 2, price: 5 },
  { cpu: 3, price: 0 },
  { cpu: 4, price: undefined },
]

function renderOrder(column, asc, refreshed = tiers) {
  function Probe() {
    // Simulate the table's sort callback, then render the latest data.
    const [sorted, setSorted] = useState(false)
    const { handleSort, sortedData } = useTierSort(sorted ? refreshed : tiers)
    if (!sorted) {
      const sort = (rows) =>
        [...rows].sort(
          (a, b) => (column.sortBy(a) - column.sortBy(b)) * (asc ? 1 : -1),
        )
      handleSort(sort, column, asc)
      setSorted(true)
    }
    return sortedData.map((row) => row.cpu).join(',')
  }
  return renderToStaticMarkup(createElement(Probe))
}

test('renamed price column keeps unknowns last and zero in order', () => {
  const price = { label: 'Hourly cost', sortBy: priceSortValue }
  assert.equal(renderOrder(price, true), '3,2,1,4')
  assert.equal(renderOrder(price, false), '2,3,1,4')
  const refreshed = [{ cpu: 1, price: 9 }, ...tiers.slice(1)]
  assert.equal(renderOrder(price, true, refreshed), '3,2,1,4')
  assert.equal(renderOrder(price, false, refreshed), '1,2,3,4')
})

test('other columns sort all tiers regardless of price availability', () => {
  const cores = { label: 'Cores', sortBy: (row) => row.cpu }
  assert.equal(renderOrder(cores, true), '1,2,3,4')
  assert.equal(renderOrder(cores, false), '4,3,2,1')
})
