// /costs reports credits per second. An unavailable rate is not a zero rate.
export function creditRunTime(balance: number | undefined, rate?: string) {
  const perSecond = typeof rate === 'string' && rate.trim() ? Number(rate) : NaN
  const hourly = perSecond * 3600
  const daily = hourly * 24
  const yearly = daily * 365
  const expenseRates =
    Number.isFinite(yearly) && hourly >= 0
      ? { hourly, daily, monthly: daily * 30, yearly }
      : null

  if (
    !expenseRates ||
    balance === undefined ||
    !Number.isFinite(balance) ||
    balance < 0
  )
    return { expenseRates, runRate: null, label: 'Unavailable' }

  if (hourly === 0)
    return { expenseRates, runRate: null, label: 'No credit usage' }

  const totalHours = balance / hourly
  if (!Number.isFinite(totalHours))
    return { expenseRates, runRate: null, label: 'Unavailable' }

  // Use the remainder after each 365-day year before taking 30-day months.
  const wholeDays = Math.floor(totalHours / 24)
  const daysInYear = wholeDays % 365
  return {
    expenseRates,
    runRate: {
      totalHours,
      years: Math.floor(wholeDays / 365),
      months: Math.floor(daysInYear / 30),
      days: daysInYear % 30,
      hours: Math.floor(totalHours % 24),
    },
    label: totalHours > 0 && totalHours < 1 ? '<1 hour' : null,
  }
}
