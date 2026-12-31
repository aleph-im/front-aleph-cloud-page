// A successful stream lookup can return zero even when the wallet holds ALEPH.
export async function readAccountBalance(
  response: Response,
  streamBalance?: number,
) {
  // The address API uses 404 for accounts with no balance record.
  if (response.status === 404) {
    return { balance: streamBalance ?? 0, creditBalance: 0 }
  }
  if (!response.ok) {
    throw new Error(`Balance request failed (${response.status})`)
  }

  const { balance, credit_balance: creditBalance = 0 } = await response.json()
  if (!Number.isFinite(balance) || !Number.isSafeInteger(creditBalance)) {
    throw new Error('Invalid balance response')
  }

  return {
    balance: streamBalance ?? (balance as number),
    creditBalance: creditBalance as number,
  }
}
