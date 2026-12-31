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

type Costs = {
  summary: CostsSummary
  resources: CostsResource[]
}

// Compare decimal rates without losing the last digits to floating point.
function rateKey(value: string): string {
  if (
    typeof value !== 'string' ||
    !/^\d+(?:\.\d+)?$/.test(value) ||
    !Number.isFinite(Number(value))
  )
    throw new Error('Invalid credit rate')
  const [units, fraction = ''] = value.split('.')
  return units.replace(/^0+(?=\d)/, '') + '.' + fraction.replace(/0+$/, '')
}

function checkConsumption(credits: number) {
  if (!Number.isSafeInteger(credits) || credits < 0)
    throw new Error('Invalid consumed credits in cost data')
}

export async function loadServiceCosts(
  includeResources: boolean,
  fetchPage: (page: number) => Promise<CostsResponse>,
): Promise<Costs> {
  const resources: CostsResource[] = []
  const seen = new Set<string>()
  const first = await fetchPage(1)
  const { summary } = first
  const total = summary.resource_count
  const rate = rateKey(summary.total_cost_credit)
  if (!Number.isSafeInteger(total) || total < 0)
    throw new Error('Invalid resource count')
  checkConsumption(summary.total_consumed_credits)
  if (!includeResources) return { summary, resources }

  // Consumption may advance while fetching pages. The account-wide rate
  // and resource count must agree before we display a single breakdown.
  for (let page = 1; ; page++) {
    const data = page === 1 ? first : await fetchPage(page)
    if (page > 1) checkConsumption(data.summary.total_consumed_credits)
    const rows = data.resources ?? []
    if (
      !Array.isArray(rows) ||
      data.summary.resource_count !== total ||
      rateKey(data.summary.total_cost_credit) !== rate ||
      (data.pagination_total != null && data.pagination_total !== total) ||
      (data.pagination_page != null && data.pagination_page !== page) ||
      resources.length + rows.length > total ||
      (rows.length === 0 && resources.length < total)
    ) {
      throw new Error('Incomplete or inconsistent cost data')
    }

    for (const row of rows) {
      if (
        typeof row.item_hash !== 'string' ||
        !row.item_hash.trim() ||
        seen.has(row.item_hash)
      )
        throw new Error('Invalid or repeated cost item')
      checkConsumption(row.consumed_credits)
      rateKey(row.cost_credit)
      seen.add(row.item_hash)
      resources.push(row)
    }
    if (resources.length === total) return { summary: data.summary, resources }
  }
}
