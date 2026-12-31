import React from 'react'
import 'twin.macro'
import Head from 'next/head'
import { CenteredContainer } from '@/components/common/CenteredContainer'
import { useCreditsDashboardPage } from './hook'
import CreditStatsHeader from './CreditStatsHeader'
import RecentPurchases from './RecentPurchases'
import CreditHistory from './CreditHistory'
import ServiceCosts from './ServiceCosts'
import ExpiringBalances from './ExpiringBalances'

export default function CreditsDashboardPage() {
  const {
    isConnected,
    accountAddress,
    accountCreditBalance,
    knownCrnHashes,
    costsSummary,
    costsResources,
    costsLoading,
    costsError,
    retryCosts,
    purchaseHistory,
    purchaseHistoryLoading,
    handleOpenTopUpModal,
    handleOpenPaymentStatusModal,
    handleOpenTransferModal,
  } = useCreditsDashboardPage()

  return (
    <>
      <Head>
        <title>Credits | Aleph Cloud</title>
        <meta
          name="description"
          content="Manage your Aleph Cloud credits. View balance, track expenses, transfer credits, and monitor service costs."
        />
      </Head>
      <CenteredContainer $variant="xl">
        {costsError && (
          <p role="alert" tw="py-6">
            Service costs are unavailable.{' '}
            <button type="button" tw="underline" onClick={retryCosts}>
              Retry
            </button>
          </p>
        )}
        {costsLoading && costsSummary && (
          <p role="status">
            Updating service costs. Showing the previous figures.
          </p>
        )}
        <CreditStatsHeader
          key={accountAddress}
          isConnected={isConnected}
          accountCreditBalance={accountCreditBalance}
          costsSummary={costsSummary}
          costsResources={costsResources}
          costsLoading={costsLoading && !costsSummary}
        />

        <RecentPurchases
          isConnected={isConnected}
          purchaseHistory={purchaseHistory}
          purchaseHistoryLoading={purchaseHistoryLoading}
          handleOpenTopUpModal={handleOpenTopUpModal}
          handleOpenPaymentStatusModal={handleOpenPaymentStatusModal}
        />

        <CreditHistory
          isConnected={isConnected}
          accountAddress={accountAddress}
          knownCrnHashes={knownCrnHashes}
          handleOpenTransferModal={handleOpenTransferModal}
        />

        {costsSummary && (
          <ServiceCosts
            isConnected={isConnected}
            costsResources={costsResources}
            costsLoading={costsLoading}
          />
        )}

        <ExpiringBalances isConnected={isConnected} />
      </CenteredContainer>
    </>
  )
}
