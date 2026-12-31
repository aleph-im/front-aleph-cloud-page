export const CREDITS_PER_USD = 1_000_000

// The form supplies decimal text for manual entries and numbers for Max.
// Check the original digits before converting so sub-credit amounts never round.
export function transferCredits(value: string | number): number | undefined {
  const raw = String(value).trim()
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) return undefined

  const [whole, fraction = ''] = raw.split('.')
  if (/[1-9]/.test(fraction.slice(6))) return undefined
  const credits = Number(whole + fraction.slice(0, 6).padEnd(6, '0'))
  if (!Number.isSafeInteger(credits) || credits <= 0) return undefined
  // Reject amounts that cannot round-trip through the numeric dollar field.
  if (Math.round(Number(raw) * CREDITS_PER_USD) !== credits) return undefined
  return credits
}

type Recipient = { amount: string | number }

export function maxTransferDollars(
  balance: number | undefined,
  recipients: Recipient[],
  index: number,
): number {
  if (balance === undefined || !Number.isSafeInteger(balance)) return 0
  let remaining = balance
  for (const [i, recipient] of recipients.entries()) {
    if (i !== index) remaining -= transferCredits(recipient.amount) ?? 0
  }
  return Math.max(0, remaining) / CREDITS_PER_USD
}

// Report the first field that takes the batch over the available balance.
export function firstExcessRecipient(balance: number, recipients: Recipient[]) {
  let remaining = balance
  return recipients.findIndex(({ amount }) => {
    remaining -= transferCredits(amount) ?? 0
    return remaining < 0
  })
}
