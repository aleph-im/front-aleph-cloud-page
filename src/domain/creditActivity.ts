type HistoryEntry = {
  amount: number
  payment_method?: string | null
  credit_ref: string
  credit_index: number
  message_timestamp: string
}

export type ActivityPage = {
  credit_history: HistoryEntry[]
  pagination_page: number
  pagination_total: number
}

type Point = { date: string; expenses: number; balance: number }

// The chart covers today and the preceding 29 calendar days in UTC.
export async function loadCreditActivity(
  balance: number,
  fetchPage: (page: number, startDate: number) => Promise<ActivityPage>,
  today = new Date(),
): Promise<Point[]> {
  if (!Number.isSafeInteger(balance)) throw new Error('Invalid credit balance')
  const start = new Date(today)
  start.setUTCHours(0, 0, 0, 0)
  start.setUTCDate(start.getUTCDate() - 29)
  const dayMs = 86_400_000
  const days = Array.from({ length: 30 }, (_, i) => ({
    date: new Date(start.getTime() + i * dayMs).toISOString().slice(0, 10),
    expenses: 0,
    netChange: 0,
  }))

  const seen = new Set<string>()
  let total: number | undefined
  for (let page = 1; ; page++) {
    const data = await fetchPage(page, start.getTime() / 1000)
    const entries = data.credit_history
    total ??= data.pagination_total
    if (
      !Array.isArray(entries) ||
      data.pagination_page !== page ||
      !Number.isSafeInteger(total) ||
      total < 0 ||
      total !== data.pagination_total ||
      seen.size + entries.length > total ||
      (!entries.length && total > 0)
    )
      throw new Error('Incomplete credit history')

    for (const entry of entries) {
      const time = Date.parse(entry.message_timestamp)
      const key = JSON.stringify([entry.credit_ref, entry.credit_index])
      if (
        typeof entry.message_timestamp !== 'string' ||
        !Number.isFinite(time) ||
        !Number.isSafeInteger(entry.amount) ||
        typeof entry.credit_ref !== 'string' ||
        !entry.credit_ref.trim() ||
        !Number.isSafeInteger(entry.credit_index) ||
        seen.has(key)
      )
        throw new Error('Invalid or repeated history entry')
      seen.add(key)
      const day = days[Math.floor((time - start.getTime()) / dayMs)]
      if (!day) continue
      // Every movement affects balance. Only recorded service expenses
      // belong in spending, matching pyaleph's get_total_consumed_credits.
      day.netChange += entry.amount
      if (entry.payment_method === 'credit_expense')
        day.expenses += Math.abs(entry.amount)
      if (
        !Number.isSafeInteger(day.netChange) ||
        !Number.isSafeInteger(day.expenses)
      )
        throw new Error('Invalid credit history total')
    }
    if (seen.size === total) break
  }

  if (!total) return []
  // Reconstruct previous closing balances from the latest wallet balance.
  const points: Point[] = []
  let closing = balance
  for (const day of days.reverse()) {
    if (!Number.isSafeInteger(closing))
      throw new Error('Invalid credit history balance')
    points.push({ date: day.date, expenses: day.expenses, balance: closing })
    closing -= day.netChange
  }
  return points.reverse()
}
