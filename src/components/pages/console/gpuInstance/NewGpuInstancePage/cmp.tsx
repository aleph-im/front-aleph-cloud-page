import GpuQuoteComparison from './GpuQuoteComparison'
import React from 'react'
import { useMemo, useRef } from 'react'
import Head from 'next/head'
import Image from 'next/image'
import {
  Button,
  TextGradient,
  NodeName,
  NodeScore,
  TableColumn,
  NoisyContainer,
  Checkbox,
  Modal,
  Icon,
} from '@aleph-front/core'
import ButtonWithInfoTooltip from '@/components/common/ButtonWithInfoTooltip'
import { CRNSpecs } from '@/domain/node'
import SelectInstanceImage from '@/components/form/SelectInstanceImage'
import SelectInstanceSpecs from '@/components/form/SelectInstanceSpecs'
import AddVolumes from '@/components/form/AddVolumes'
import AddSSHKeys from '@/components/form/AddSSHKeys'
import AddDomains from '@/components/form/AddDomains'
import AddNameAndTags from '@/components/form/AddNameAndTags'
import CheckoutSummary from '@/components/form/CheckoutSummary'
import { EntityDomainType, EntityType } from '@/helpers/constants'
import { useSettings } from '@/hooks/common/useSettings'
import { CenteredContainer } from '@/components/common/CenteredContainer'
import Form from '@/components/form/Form'
import SwitchToggleContainer from '@/components/common/SwitchToggleContainer'
import NewEntityTab from '@/components/common/NewEntityTab'
import NodesTable from '@/components/common/NodesTable'
import SpinnerOverlay from '@/components/common/SpinnerOverlay'
import { CompositeSectionTitle } from '@/components/common/CompositeTitle'
import { PageProps } from '@/types/types'
import Strong from '@/components/common/Strong'
import CRNList from '../../../../common/CRNList'
import BackButtonSection from '@/components/common/BackButtonSection'
import BorderBox from '@/components/common/BorderBox'
import ExternalLink from '@/components/common/ExternalLink'
import { useNewGpuInstancePage } from './hook'
import CheckoutButton from '@/components/form/CheckoutButton'

export default function NewGpuInstancePage({ mainRef }: PageProps) {
  const {
    address,
    accountCreditBalance,
    manuallySelectCRNDisabled,
    manuallySelectCRNDisabledMessage,
    createInstanceDisabled,
    createInstanceButtonTitle,
    minimumBalanceNeeded,
    insufficientFundsInfo,
    values,
    control,
    errors,
    cost,
    node,
    nodeSpecs,
    selectedModal,
    setSelectedModal,
    selectedNode,
    setSelectedNode,
    termsAndConditions,
    shouldRequestTermsAndConditions,
    aggregatedSpecs,
    compatibleNodesCount,
    handleManuallySelectCRN,
    handleSelectNode,
    handleSubmit,
    handleCloseModal,
    handleBack,
    handleRequestTermsAndConditionsAgreement,
    handleAcceptTermsAndConditions,
    handleCheckTermsAndConditions,
  } = useNewGpuInstancePage()

  const { apiServer } = useSettings()

  const columns = useMemo(() => {
    return [
      {
        label: 'NAME',
        render: (node) => (
          <NodeName
            hash={node.hash}
            name={node.name}
            picture={node.picture}
            ImageCmp={Image}
            apiServer={apiServer}
          />
        ),
      },
      {
        label: 'SCORE',
        render: (node) => <NodeScore score={node.score} />,
      },
      {
        label: 'GPU',
        render: (node) => node?.selectedGpu?.model,
      },
      {
        label: '',
        align: 'right',
        render: () => (
          <div tw="flex gap-3 justify-end">
            <Button
              type="button"
              kind="functional"
              size="md"
              variant="warning"
              onClick={() => setSelectedModal('node-list')}
            >
              Change GPU
            </Button>
          </div>
        ),
      },
    ] as TableColumn<CRNSpecs>[]
  }, [apiServer, setSelectedModal])

  const nodeData = useMemo(() => (node ? [node] : []), [node])
  const manuallySelectButtonRef = useRef<HTMLButtonElement>(null)

  return (
    <>
      <Head>
        <title>Console | New GPU Instance | Aleph Cloud</title>
        <meta
          name="description"
          content="Create a new GPU-enabled virtual machine on Aleph Cloud"
        />
      </Head>
      <BackButtonSection handleBack={handleBack} />
      <Form onSubmit={handleSubmit} errors={errors}>
        <section tw="px-0 py-0 md:py-8">
          <CenteredContainer>
            <NewEntityTab selected="gpu-instance" />
          </CenteredContainer>
        </section>
        <section tw="px-0 pt-20 pb-6 md:py-10">
          <CenteredContainer>
            <CompositeSectionTitle number={1}>Select GPU</CompositeSectionTitle>
            <p>
              Select a GPU for your instance. This will determine the available
              tiers and configuration options. Operating under the{' '}
              <Strong>credit-based</Strong> payment system, your credits are
              deducted only as you consume resources, ensuring you pay exactly
              for what you use.
            </p>
            <div tw="px-0 mt-12 mb-6 min-h-[6rem] relative">
              <NoisyContainer>
                {node?.selectedGpu ? (
                  <div tw="flex items-center justify-between p-2">
                    <div tw="flex items-center gap-4">
                      <Icon name="cube" size="lg" tw="opacity-60" />
                      <div>
                        <p className="tp-body2" tw="opacity-60 mb-1">
                          Selected GPU
                        </p>
                        <p className="tp-body1 font-bold">
                          {node.selectedGpu.model}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      kind="functional"
                      size="md"
                      variant="warning"
                      onClick={handleManuallySelectCRN}
                    >
                      Change GPU
                    </Button>
                  </div>
                ) : (
                  <div tw="p-6 text-center">
                    <p tw="mb-4 opacity-60">No GPU selected yet</p>
                    <ButtonWithInfoTooltip
                      ref={manuallySelectButtonRef}
                      type="button"
                      kind="functional"
                      variant="warning"
                      size="md"
                      disabled={manuallySelectCRNDisabled}
                      tooltipContent={manuallySelectCRNDisabledMessage}
                      onClick={handleManuallySelectCRN}
                    >
                      Select GPU
                    </ButtonWithInfoTooltip>
                  </div>
                )}
              </NoisyContainer>
            </div>
          </CenteredContainer>
        </section>
        <section tw="px-0 pt-20 pb-6 md:py-10">
          <CenteredContainer>
            <CompositeSectionTitle number={2}>
              Select your tier
            </CompositeSectionTitle>
            <p>
              Please select one of the available instance tiers as a base for
              your VM. Tiers are filtered based on your selected GPU.
            </p>

            <div tw="px-0 my-6 relative">
              <SpinnerOverlay show={!!node && !nodeSpecs} />
              <SelectInstanceSpecs
                name="specs"
                control={control}
                type={EntityType.GpuInstance}
                gpuModel={node?.selectedGpu?.model}
                isPersistent
                nodeSpecs={nodeSpecs}
                aggregatedSpecs={aggregatedSpecs}
              >
                {!node && (
                  <div tw="mt-6 text-center">
                    First select your GPU in the previous step
                  </div>
                )}
              </SelectInstanceSpecs>
            </div>
          </CenteredContainer>
        </section>
        <section tw="px-0 pt-20 pb-6 md:py-10">
          <CenteredContainer>
            <CompositeSectionTitle number={3}>
              Choose an image
            </CompositeSectionTitle>
            <p>
              Chose a base image for your GPU Instance. It&apos;s the base
              system that you will be able to customize.
            </p>
            <div tw="px-0 mt-12 mb-6">
              <SelectInstanceImage name="image" control={control} />
            </div>
          </CenteredContainer>
        </section>
        <section tw="px-0 pt-20 pb-6 md:py-10">
          <CenteredContainer>
            <CompositeSectionTitle number={4}>
              Configure SSH Key
            </CompositeSectionTitle>
            <p>
              Access your cloud instances securely. Give existing key&apos;s
              below access to this instance or add new keys. Remember, storing
              private keys safely is crucial for security. If you need help, our
              support team is always ready to assist.
            </p>
            <div tw="px-0 my-6">
              <AddSSHKeys name="sshKeys" control={control} />
            </div>
          </CenteredContainer>
        </section>
        <section tw="px-0 pt-20 pb-6 md:py-10">
          <CenteredContainer>
            <CompositeSectionTitle number={5}>
              Name and tags
            </CompositeSectionTitle>
            <p tw="mb-6">
              Organize and identify your instances more effectively by assigning
              a unique name, obtaining a hash reference, and defining multiple
              tags. This helps streamline your development process and makes it
              easier to manage your web3 instances.
            </p>
            <AddNameAndTags
              control={control}
              entityType={EntityType.Instance}
            />
          </CenteredContainer>
        </section>
        <section tw="px-0 pt-20 pb-6 md:py-10">
          <CenteredContainer>
            <CompositeSectionTitle number={6}>
              Advanced Configuration Options
            </CompositeSectionTitle>
            <p tw="mb-6">
              Customize your GPU Instance with our Advanced Configuration
              Options. Add volumes, custom domains, or select a specific CRN
              node.
            </p>
            <div tw="px-0 my-6">
              <div tw="mb-4">
                <SwitchToggleContainer label="Add Volume">
                  <TextGradient forwardedAs="h2" type="h6" color="main0">
                    Add volumes
                  </TextGradient>
                  <AddVolumes
                    name="volumes"
                    control={control}
                    systemVolume={values.systemVolume}
                  />
                </SwitchToggleContainer>
              </div>
              <div tw="mb-4">
                <SwitchToggleContainer label="Add Custom Domain">
                  <TextGradient forwardedAs="h2" type="h6" color="main0">
                    Custom domain
                  </TextGradient>
                  <p tw="mb-6">
                    You have the ability to configure a domain name to access
                    your cloud instances. By setting up a user-friendly custom
                    domain, accessing your instances becomes easier and more
                    intuitive. It&amp;s another way we&amp;re making web3 cloud
                    management as straightforward as possible.
                  </p>
                  <AddDomains
                    name="domains"
                    control={control}
                    entityType={EntityDomainType.Instance}
                  />
                </SwitchToggleContainer>
              </div>
              <div tw="mb-4">
                <SwitchToggleContainer label="Custom Node Selection">
                  <TextGradient forwardedAs="h2" type="h6" color="main0">
                    CRN Node Selection
                  </TextGradient>
                  <p tw="mb-6">
                    By default, the best performing CRN node with your selected
                    GPU is automatically chosen. You can manually select a
                    different node with the same GPU below if needed.
                  </p>
                  {node && (
                    <NoisyContainer>
                      <NodesTable
                        columns={columns}
                        data={nodeData}
                        rowProps={() => ({ className: '_active' })}
                      />
                    </NoisyContainer>
                  )}
                </SwitchToggleContainer>
              </div>
            </div>
          </CenteredContainer>
        </section>

        {node?.selectedGpu && values.specs && (
          <CenteredContainer>
            <GpuQuoteComparison
              hourlyCredits={
                cost.loading || cost.error ? undefined : cost.cost.cost
              }
            />
          </CenteredContainer>
        )}

        <CheckoutSummary
          control={control}
          address={address}
          cost={cost}
          unlockedAmount={accountCreditBalance}
          mainRef={mainRef}
          minimumBalanceNeeded={minimumBalanceNeeded}
          insufficientFunds={insufficientFundsInfo}
          description={
            <>
              Aleph Cloud runs on a <strong>credit-based system</strong>,
              designed for flexibility and transparency. You can top up credits
              with <strong>fiat, USDC, or ALEPH</strong>. Your credits are
              deducted only as you consume resources, ensuring you pay exactly
              for what you use.
            </>
          }
          button={
            <CheckoutButton
              disabled={createInstanceDisabled}
              title={createInstanceButtonTitle}
              isFooter={false}
              shouldRequestTermsAndConditions={shouldRequestTermsAndConditions}
              handleRequestTermsAndConditionsAgreement={
                handleRequestTermsAndConditionsAgreement
              }
              handleSubmit={handleSubmit}
              insufficientFunds={insufficientFundsInfo}
            />
          }
        />
      </Form>

      {/* Node List Modal */}
      <Modal
        open={selectedModal === 'node-list'}
        onClose={handleCloseModal}
        width="80rem"
        header=""
        content={
          <>
            {node?.selectedGpu?.model && values.specs && (
              <BorderBox $color="warning" tw="mb-6">
                <div tw="flex items-start gap-3">
                  <Icon name="warning" tw="flex-shrink-0 mt-0.5" />
                  <p className="tp-body1">
                    The node list below is filtered to show only{' '}
                    <Strong>{compatibleNodesCount}</Strong> nodes with{' '}
                    <Strong>{node.selectedGpu.model}</Strong> GPU compatible
                    with your selected tier.
                  </p>
                </div>
              </BorderBox>
            )}
            <CRNList
              enableGpu
              selected={selectedNode}
              onSelectedChange={setSelectedNode}
              filterBySpecs={node ? values.specs : undefined}
            />
          </>
        }
        footer={
          <div tw="w-full flex justify-end">
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={handleSelectNode}
              disabled={!selectedNode}
              tw="ml-auto!"
            >
              Continue
            </Button>
          </div>
        }
      />

      {/* Terms and Conditions Modal */}
      <Modal
        open={selectedModal === 'terms-and-conditions' && !!termsAndConditions}
        onClose={handleCloseModal}
        width="34rem"
        header={
          <TextGradient type="h6">Accept Terms & Conditions</TextGradient>
        }
        content={
          termsAndConditions && (
            <div tw="flex items-center gap-4 max-w-md mb-8">
              <Checkbox
                onChange={handleCheckTermsAndConditions}
                checked={!!values.termsAndConditions}
              />
              <div className="tp-body">
                I have read, understood, and agree to the{' '}
                <ExternalLink
                  text="Terms & Conditions"
                  href={termsAndConditions.url}
                  color="main0"
                  typo="body3"
                  underline
                />{' '}
                of this Core Resouce Node.
              </div>
            </div>
          )
        }
        footer={
          <div tw="w-full flex justify-between">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={handleCloseModal}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              onClick={handleAcceptTermsAndConditions}
              disabled={!values.termsAndConditions}
            >
              Confirm & Proceed
            </Button>
          </div>
        }
      />
    </>
  )
}
