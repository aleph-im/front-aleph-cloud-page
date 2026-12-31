// Both quotes cover the full instance. Never extrapolate a per-card rate.
export function compareGpuQuotes(
  hourlyUsd: number | undefined,
  otherRate: string,
  hours: string,
): { message: string } | { alephTotal: number; otherTotal: number } {
  if (!hourlyUsd || !Number.isFinite(hourlyUsd) || hourlyUsd < 0) {
    return { message: 'Waiting for a valid GPU checkout estimate.' }
  }

  const duration = Number(hours)
  if (!/^\d+$/.test(hours.trim()) || duration < 1 || duration > 8784) {
    return { message: 'Enter 1 to 8,784 whole hours.' }
  }

  const other = Number(otherRate)
  if (!/^(?:\d+|\d*\.\d{1,6})$/.test(otherRate.trim()) || other <= 0) {
    return {
      message: 'Enter a positive USD rate with up to six decimal places.',
    }
  }

  const alephTotal = hourlyUsd * duration
  const otherTotal = other * duration
  if (
    [alephTotal, otherTotal].some(
      (value) => value > Number.MAX_SAFE_INTEGER / 100,
    )
  ) {
    return { message: 'The quote is too large to compare.' }
  }
  return { alephTotal, otherTotal }
}
