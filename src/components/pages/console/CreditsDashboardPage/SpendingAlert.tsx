import React, { useEffect, useState } from 'react'
import 'twin.macro'
import { NoisyContainer } from '@aleph-front/core'
import { CREDITS_PER_USD } from '@/domain/credit'
import { alertCents, dailyRateCents } from '@/domain/spendingAlert'
import { getApiServer } from '@/helpers/server'

function useDailyRate(address: string) {
  const [rate, setRate] = useState<number | null>()

  useEffect(() => {
    let controller: AbortController | undefined
    let timer: number
    const check = async () => {
      controller?.abort()
      window.clearTimeout(timer)
      if (document.hidden) {
        setRate(undefined)
        return
      }
      controller = new AbortController()
      const { signal } = controller
      timer = window.setTimeout(() => {
        controller?.abort()
        setRate(null)
      }, 15000)
      try {
        const params = new URLSearchParams({ address, include_details: '0' })
        const response = await fetch(
          `${getApiServer()}/api/v0/costs?${params}`,
          {
            signal,
            cache: 'no-store',
          },
        )
        if (!response.ok) throw new Error('Costs unavailable')
        const data = await response.json()
        if (!signal.aborted)
          setRate(
            dailyRateCents(data.summary?.total_cost_credit, CREDITS_PER_USD) ??
              null,
          )
      } catch {
        if (!signal.aborted) setRate(null)
      } finally {
        if (!signal.aborted) window.clearTimeout(timer)
      }
    }
    check()
    const interval = window.setInterval(check, 5 * 60 * 1000)
    document.addEventListener('visibilitychange', check)
    return () => {
      controller?.abort()
      window.clearTimeout(timer)
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', check)
    }
  }, [address])

  return rate
}

function RateStatus({
  address,
  threshold,
}: {
  address: string
  threshold: number
}) {
  const rate = useDailyRate(address)
  if (rate === undefined) return <p role="status">Checking daily rate…</p>
  if (rate === null)
    return (
      <p role="status">
        Daily rate unavailable. The alert will retry automatically.
      </p>
    )

  const warning = rate >= threshold
  const estimate =
    rate === 0 ? 'Under $0.01' : 'About $' + (rate / 100).toFixed(2)
  return (
    <p role={warning ? 'alert' : 'status'} tw="mt-2">
      {warning && <strong>Spending alert. </strong>}
      {estimate} per day at the current rate,{' '}
      {warning ? 'at or above' : 'below'} your ${(threshold / 100).toFixed(2)}{' '}
      threshold.
    </p>
  )
}

// The parent keys this component by address so an account switch resets both
// the input and the request before another account's data can be displayed.
export default function SpendingAlert({ address }: { address: string }) {
  const key = 'aleph:daily-rate:v1:' + address
  const [draft, setDraft] = useState('')
  const [threshold, setThreshold] = useState<number>()
  const [error, setError] = useState('')

  useEffect(() => {
    function read() {
      try {
        const saved = window.localStorage.getItem(key) ?? ''
        const cents = alertCents(saved)
        setDraft(cents ? saved : '')
        setThreshold(cents)
        setError('')
      } catch {
        setError('Browser storage unavailable. Cannot load saved alerts.')
      }
    }
    read()
    function sync(event: StorageEvent) {
      if (!event.key || event.key === key) read()
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])

  function save(value: string | undefined) {
    const cents = value === undefined ? undefined : alertCents(value)
    if (value !== undefined && !cents) {
      setError('Enter $0.01 to $999,999,999.99 with up to two decimal places.')
      return
    }
    try {
      if (value === undefined) window.localStorage.removeItem(key)
      else window.localStorage.setItem(key, value.trim())
      setThreshold(cents)
      setDraft(value?.trim() ?? '')
      setError('')
    } catch {
      setError('Cannot update browser storage. Alert settings are unchanged.')
    }
  }

  return (
    <NoisyContainer tw="mb-6">
      <details>
        <summary tw="cursor-pointer">
          Daily spending alert · {threshold ? 'On' : 'Off'}
        </summary>
        <p tw="mt-2" className="tp-body3">
          Warn here when the current service rate reaches your daily threshold.
          Checked every five minutes while this dashboard is visible. Saved for
          this wallet in this browser. This estimate does not cap spending or
          send notifications.
        </p>
        <form
          tw="flex flex-wrap items-center gap-3 mt-2"
          onSubmit={(e) => {
            e.preventDefault()
            save(draft)
          }}
        >
          <label>
            USD per day{' '}
            <input
              tw="border rounded px-2 py-1 bg-transparent"
              inputMode="decimal"
              value={draft}
              placeholder="5.00"
              onChange={(e) => setDraft(e.target.value)}
            />
          </label>
          <button type="submit" tw="underline">
            {threshold ? 'Update alert' : 'Enable alert'}
          </button>
          {threshold && (
            <button
              type="button"
              tw="underline"
              onClick={() => save(undefined)}
            >
              Turn off
            </button>
          )}
        </form>
      </details>
      {error && <p role="alert">{error}</p>}
      {threshold && <RateStatus address={address} threshold={threshold} />}
    </NoisyContainer>
  )
}
