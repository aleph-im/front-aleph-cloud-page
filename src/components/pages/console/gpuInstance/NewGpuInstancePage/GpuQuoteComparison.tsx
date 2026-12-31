import React, { useState } from 'react'
import { CREDITS_PER_USD } from '@/domain/credit'
import { compareGpuQuotes } from '@/domain/gpuComparison'

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 6,
})

export default function GpuQuoteComparison({
  hourlyCredits,
}: {
  hourlyCredits?: number
}) {
  const [hours, setHours] = useState('720')
  const [otherRate, setOtherRate] = useState('')
  const rate =
    hourlyCredits === undefined ? undefined : hourlyCredits / CREDITS_PER_USD
  const result = compareGpuQuotes(rate, otherRate, hours)

  return (
    <details tw="py-6">
      <summary tw="cursor-pointer font-bold">Compare GPU costs</summary>
      <p tw="my-4">
        Use an hourly quote for the same GPU model and count, CPU, RAM, storage
        and region. Check bandwidth and extra fees separately. 720 hours is 30
        days running continuously.
      </p>
      <div
        tw="flex flex-wrap gap-4"
        onKeyDown={(event) => {
          // The calculator lives inside the deployment form.
          if (event.key === 'Enter') event.preventDefault()
        }}
      >
        <label>
          Other cloud (USD per instance hour)
          <input
            tw="block p-2 rounded border bg-transparent max-w-full"
            inputMode="decimal"
            value={otherRate}
            placeholder="e.g. 1.25"
            onChange={(event) => setOtherRate(event.target.value)}
          />
        </label>
        <label>
          Running hours
          <input
            tw="block p-2 rounded border bg-transparent max-w-full"
            inputMode="numeric"
            value={hours}
            onChange={(event) => setHours(event.target.value)}
          />
        </label>
      </div>
      <output tw="block mt-4" aria-live="polite">
        {'message' in result ? (
          result.message
        ) : (
          <>
            Aleph estimate {usd.format(result.alephTotal)} · Other cloud{' '}
            {usd.format(result.otherTotal)}
          </>
        )}
      </output>
      <p className="tp-body2" tw="mt-2">
        Based on the checkout estimate and your quote at constant rates. These
        inputs do not change deployment or billing.
      </p>
    </details>
  )
}
