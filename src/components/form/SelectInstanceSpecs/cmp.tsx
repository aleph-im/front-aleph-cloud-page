import React, { KeyboardEvent, memo, useCallback, useMemo } from 'react'
/* eslint-disable @next/next/no-img-element */
import { useSelectInstanceSpecs } from '@/hooks/form/useSelectInstanceSpecs'
import {
  Button,
  FormError,
  Icon,
  NoisyContainer,
  TableColumn,
  TextGradient,
} from '@aleph-front/core'
import { convertByteUnits } from '@/helpers/utils'
import { SelectInstanceSpecsProps, SpecsDetail } from './types'
import { EntityType } from '@/helpers/constants'
import Price from '@/components/common/Price'
import Table from '@/components/common/Table'
import { tierHourlyCredits } from '@/domain/instanceTier'
import InfoTooltipButton from '@/components/common/InfoTooltipButton'
import { priceSortValue, useTierSort } from './useTierSort'

export const SelectInstanceSpecs = memo((props: SelectInstanceSpecsProps) => {
  const {
    specsCtrl,
    options,
    pricingAggregate,
    gpuTiers,
    type,
    isPersistent,
    showOpenClawSpotlight = false,
  } = useSelectInstanceSpecs(props)

  const columns = useMemo(() => {
    const cols = [
      {
        label: 'Cores',
        sortable: true,
        sortBy: (row: SpecsDetail) => row.specs.cpu,
        render: (row: SpecsDetail) => (
          <>
            {`${row.specs.cpu} x86 64bit`}
            {showOpenClawSpotlight &&
              row.specs.cpu === 2 &&
              row.specs.ram === 4096 && (
                <span className="spotlight-label">Best for OpenClaw 🦞</span>
              )}
          </>
        ),
      },
      {
        label: 'RAM',
        align: 'right',
        sortable: true,
        sortBy: (row: SpecsDetail) => row.ram,
        render: (row: SpecsDetail) => row.ram,
      },
      {
        label: 'Price',
        align: 'right',
        sortable: true,
        sortBy: priceSortValue,
        render: (row: SpecsDetail) => (
          <span tw="flex items-center justify-end gap-1">
            {row.price === undefined ? (
              <span>—</span>
            ) : (
              <Price
                type="credit"
                value={row.price}
                duration={'h'}
                decimals={
                  // Six USD decimals preserve whole credits (129,375 credits/h = $0.129375/h).
                  type === EntityType.GpuInstance ? 6 : 4
                }
              />
            )}
          </span>
        ),
      },
      {
        label: '',
        width: '25%',
        align: 'right',
        render: (row: SpecsDetail) => {
          return (
            <>
              {row.specs.disabled ? (
                <div
                  className="fs-12 tp-body2"
                  tw="inline-block text-center py-2 px-4"
                >
                  <InfoTooltipButton
                    tooltipContent={
                      row.specs.disabledReason || 'Tier not available'
                    }
                    plain
                    my="center-right"
                    at="bottom-right"
                  />
                </div>
              ) : (
                <Button
                  color="main0"
                  variant="tertiary"
                  kind="default"
                  size="md"
                  type="button"
                  onClick={(e) => e.preventDefault()}
                  tabIndex={-1}
                  className="check-button"
                  style={{
                    visibility: row.isActive ? 'visible' : 'hidden',
                    opacity: row.isActive ? '1' : '0',
                    transition: 'all ease-in-out 500ms 0ms',
                    transitionProperty: 'opacity visibility',
                  }}
                >
                  <Icon name="check" size="lg" />
                </Button>
              )}
            </>
          )
        },
      },
    ] as TableColumn<SpecsDetail>[]

    if (type === EntityType.Instance || type === EntityType.GpuInstance) {
      cols.splice(2, 0, {
        label: 'HDD',
        align: 'right',
        sortable: true,
        sortBy: (row: SpecsDetail) => row.storage,
        render: (row: SpecsDetail) => {
          return <span>{row.storage}</span>
        },
      })
    }

    return cols
  }, [type, showOpenClawSpotlight])

  // ------------------------------------------

  const { cpu } = specsCtrl.field.value || {}

  const data = useMemo(() => {
    return options.map((specs) => {
      const { storage, ram } = specs
      const isActive = cpu === specs.cpu

      return {
        specs,
        isActive,
        storage: convertByteUnits(storage, {
          from: 'MiB',
          to: 'GiB',
          displayUnit: true,
        }),
        ram: convertByteUnits(ram, {
          from: 'MiB',
          to: 'GiB',
          displayUnit: true,
        }),
        price: tierHourlyCredits(
          pricingAggregate,
          specs,
          type,
          isPersistent,
          gpuTiers,
        ),
      }
    })
  }, [cpu, options, pricingAggregate, type, isPersistent, gpuTiers])

  const { sortedData, handleSort } = useTierSort(data)

  const getRowKey = useCallback((row: SpecsDetail) => row.specs.cpu + '', [])

  const { onChange, ref } = specsCtrl.field

  const isSpotlightRow = useCallback(
    (row: SpecsDetail) =>
      showOpenClawSpotlight && row.specs.cpu === 2 && row.specs.ram === 4096,
    [showOpenClawSpotlight],
  )

  const handleRowProps = useCallback(
    (row: SpecsDetail, rowIndex: number) => ({
      tabIndex: row.specs.disabled ? -1 : 0,
      className: `${row.specs.disabled ? '_disabled' : ''} ${
        row.isActive ? '_active' : ''
      } ${isSpotlightRow(row) ? '_spotlight' : ''}`,
      ref: rowIndex === 0 ? ref : undefined,
      onClick: () => {
        if (row.specs.disabled) return
        onChange(row.specs)
      },
      onKeyDown: (e: KeyboardEvent) => {
        if (e.code !== 'Space' && e.code !== 'Enter') return
        if (row.specs.disabled) return

        e.preventDefault()
        onChange(row.specs)
      },
    }),
    [onChange, ref, isSpotlightRow],
  )

  return (
    <NoisyContainer>
      <TextGradient forwardedAs="h3" type="h7" tw="mb-6">
        Available resources
      </TextGradient>
      <div tw="max-w-full overflow-x-auto" style={{ padding: '1.5rem' }}>
        <Table
          borderType="none"
          rowNoise
          rowKey={getRowKey}
          rowProps={handleRowProps}
          columns={columns}
          data={sortedData}
          onSort={handleSort}
          clickableRows
        />
        {specsCtrl.fieldState.error && (
          <FormError error={specsCtrl.fieldState.error} />
        )}
      </div>
      {props.children}
    </NoisyContainer>
  )
})
SelectInstanceSpecs.displayName = 'SelectInstanceSpecs'

export default SelectInstanceSpecs
