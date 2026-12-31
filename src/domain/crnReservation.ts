export type ReserveCRNResourcesResult =
  | { reserved: true; error?: never }
  | { reserved: false; error: string; insufficientCapacity?: boolean }

// The agent returns plain text for insufficient capacity. A generic 503
// (e.g. from a proxy) does not tell us whether a reservation was made.
const capacityMessage =
  'This CRN cannot reserve the requested resources at this time.'

export async function requestReservation(
  url: string,
  options: RequestInit,
  timeoutMs = 20_000,
): Promise<ReserveCRNResourcesResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    })
    const body = await response.text()
    if (response.status === 503 && body.trim() === capacityMessage) {
      return {
        reserved: false,
        insufficientCapacity: true,
        error: capacityMessage,
      }
    }
    if (!response.ok) {
      return {
        reserved: false,
        error: `The node rejected the capacity check (HTTP ${response.status}).`,
      }
    }
    if (JSON.parse(body)?.status === 'reserved') return { reserved: true }
    return { reserved: false, error: 'The node did not confirm capacity.' }
  } catch {
    return {
      reserved: false,
      error: controller.signal.aborted
        ? 'The node capacity check timed out.'
        : 'Could not confirm the node capacity.',
    }
  } finally {
    clearTimeout(timer)
  }
}
