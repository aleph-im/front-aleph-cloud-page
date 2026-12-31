// A threshold in USD with cent precision. Reject partial numbers and zero.
export function alertCents(value: string): number | undefined {
  const text = value.trim()
  if (!/^(?:\d{1,9}(?:\.\d{1,2})?|\.\d{1,2})$/.test(text)) return
  const [whole, fraction = ''] = text.split('.')
  const cents = Number(whole + fraction.padEnd(2, '0'))
  return cents > 0 ? cents : undefined
}

// Compare the current rate over 24 hours, not transfers or historical spend.
// Truncate to whole cents only after scaling the API decimal exactly. Rounding
// $0.999999 up to $1.00 would trigger a $1 warning too soon.
export function dailyRateCents(rate: unknown, creditsPerUsd: number) {
  if (
    typeof rate !== 'string' ||
    rate.length > 100 ||
    !/^\d+(?:\.\d+)?$/.test(rate) ||
    !Number.isSafeInteger(creditsPerUsd) ||
    creditsPerUsd <= 0
  )
    return
  const [units, fraction = ''] = rate.split('.')
  const scaled = BigInt(units + fraction)
  const cents = Number(
    (scaled * 86400n * 100n) /
      (BigInt(creditsPerUsd) * 10n ** BigInt(fraction.length)),
  )
  return Number.isSafeInteger(cents) ? cents : undefined
}
