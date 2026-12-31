import { useCallback, useMemo } from 'react'
import { useFieldArray } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useAppState } from '@/contexts/appState'
import {
  openCreditTransferModal,
  closeCreditTransferModal,
  openTransferStatusModal,
} from '@/store/ui'
import { useForm } from '@/hooks/common/useForm'
import {
  stepsCatalog,
  useCheckoutNotification,
} from '@/hooks/form/useCheckoutNotification'
import { useCreditTransfer } from '@/hooks/common/useCreditTransfer'
import { useConnection } from '@/hooks/common/useConnection'
import { CREDITS_PER_USD, maxTransferDollars } from '@/domain/creditAmount'
import {
  CreditTransferFormData,
  creditTransferSchemaForBalance,
} from '@/helpers/schemas/credit'
import {
  UseCreditTransferModalReturn,
  UseCreditTransferModalFormReturn,
} from './types'

const defaultValues = {
  recipients: [
    { address: '', amount: '' as unknown as number, expiration: '' },
  ],
} as CreditTransferFormData

export function useCreditTransferModal(): UseCreditTransferModalReturn {
  const [state, dispatch] = useAppState()

  const isOpen = state.ui.isCreditTransferModalOpen

  const handleOpen = useCallback(() => {
    dispatch(openCreditTransferModal())
  }, [dispatch])

  const handleClose = useCallback(() => {
    dispatch(closeCreditTransferModal())
  }, [dispatch])

  return { isOpen, handleOpen, handleClose }
}

export function useCreditTransferModalForm(): UseCreditTransferModalFormReturn {
  const [, dispatch] = useAppState()
  const { transfer } = useCreditTransfer()
  const { creditBalance } = useConnection({ triggerOnMount: false })
  const { handleClose } = useCreditTransferModal()
  const { next, stop } = useCheckoutNotification({})

  const resolver = useMemo(
    () => zodResolver(creditTransferSchemaForBalance(creditBalance)),
    [creditBalance],
  )

  const onSubmit = useCallback(
    async (data: CreditTransferFormData) => {
      const nSteps = [stepsCatalog['creditTransfer']]

      // Convert $ amounts to credits
      const recipients = data.recipients.map((r) => ({
        address: r.address,
        amount: Math.round(r.amount * CREDITS_PER_USD),
        ...(r.expiration && {
          expiration: new Date(r.expiration).getTime(),
        }),
      }))

      try {
        await next(nSteps)
        const itemHash = await transfer(recipients)

        handleClose()
        dispatch(openTransferStatusModal(itemHash))

        return itemHash
      } finally {
        await stop()
      }
    },
    [transfer, handleClose, dispatch, next, stop],
  )

  const {
    control,
    handleSubmit,
    formState: { errors },
    setValue,
    getValues,
    requestState: { loading: isSubmitLoading },
  } = useForm({
    defaultValues,
    onSubmit,
    onSuccess: async () => undefined,
    resolver,
  })

  const fieldArray = useFieldArray({
    control,
    name: 'recipients',
  })

  const handleFillMax = useCallback(
    (index: number) => {
      const maxForThis = maxTransferDollars(
        creditBalance,
        getValues('recipients'),
        index,
      )

      setValue(`recipients.${index}.amount`, maxForThis, {
        shouldValidate: true,
      })
    },
    [creditBalance, getValues, setValue],
  )

  return {
    control,
    handleSubmit,
    errors,
    isSubmitLoading,
    fieldArray,
    creditBalance,
    handleFillMax,
  }
}
