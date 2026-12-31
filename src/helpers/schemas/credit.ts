import { z } from 'zod'
import { firstExcessRecipient, transferCredits } from '@/domain/creditAmount'

export const paymentCurrencySchema = z.enum(['ALEPH', 'USDC', 'CARD'], {
  error: 'Please select a valid payment method',
})

export const paymentChainSchema = z.enum(['ethereum', 'ethereum-sepolia'])

export const paymentProviderSchema = z.enum(['WALLET'])

export const topUpCreditsSchema = z.object({
  amount: z.preprocess(
    (value) =>
      value === '' || value === undefined ? undefined : Number(value),
    z
      .number({
        error: (issue) =>
          issue.input === undefined
            ? 'Amount is required'
            : 'Amount must be a number',
      })
      .positive('Amount must be greater than 0')
      .max(100000, 'Amount cannot exceed 100,000'),
  ),
  chain: paymentChainSchema,
  provider: paymentProviderSchema,
  currency: paymentCurrencySchema,
})

export type TopUpCreditsFormData = z.infer<typeof topUpCreditsSchema>
export type PaymentChain = z.infer<typeof paymentChainSchema>
export type PaymentProvider = z.infer<typeof paymentProviderSchema>
export type PaymentCurrency = z.infer<typeof paymentCurrencySchema>

export type TokenEstimationRequest = {
  blockchain: string
  token: string
  amount: string
}

export type TokenEstimationResponse = {
  tokenAmount: string
  tokenSymbol: string
  creditAmount: number
  creditBonusAmount: number
  totalPrice: number
  price: number
  bonusRatio: number
  timestamp: number
}

export type CreditEstimationRequest = {
  blockchain: string
  token: string
  creditAmount: number
}

// Credit transfer schema
export const creditTransferRecipientSchema = z.object({
  address: z
    .string()
    .min(1, 'Address is required')
    .regex(/^0x[a-fA-F0-9]{40}$/, 'Invalid Ethereum address'),
  amount: z
    .union([z.string(), z.number()])
    .refine((value) => transferCredits(value) !== undefined, {
      message: 'Enter at least $0.000001 with up to six decimal places',
    })
    .transform(Number),
  expiration: z.string().optional(),
})

export const creditTransferSchema = z
  .object({
    recipients: z
      .array(creditTransferRecipientSchema)
      .min(1, 'At least one recipient is required'),
  })
  .refine(
    (data) => {
      const addresses = data.recipients
        .map((r) => r.address.toLowerCase())
        .filter(Boolean)
      return new Set(addresses).size === addresses.length
    },
    {
      message:
        'Duplicate recipient addresses are not allowed in a single transfer',
      path: ['recipients'],
    },
  )

export function creditTransferSchemaForBalance(balance?: number) {
  return creditTransferSchema.superRefine(({ recipients }, ctx) => {
    if (balance === undefined || !Number.isSafeInteger(balance)) {
      ctx.addIssue({
        code: 'custom',
        path: ['recipients', 0, 'amount'],
        message: 'Credit balance unavailable. Refresh before transferring.',
      })
      return
    }

    const index = firstExcessRecipient(balance, recipients)
    if (index !== -1) {
      ctx.addIssue({
        code: 'custom',
        path: ['recipients', index, 'amount'],
        message: 'Total exceeds available credits',
      })
    }
  })
}

export type CreditTransferFormData = z.infer<typeof creditTransferSchema>
export type CreditTransferRecipient = z.infer<
  typeof creditTransferRecipientSchema
>

export type CreditEstimationResponse = {
  tokenAmount: string
  tokenAmountInUnits: number // Token amount converted from wei to whole units
  tokenSymbol: string
  creditAmount: number
  creditBonusAmount: number
  price: number
  bonusRatio: number
  timestamp: number
}
