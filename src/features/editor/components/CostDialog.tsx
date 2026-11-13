import { Fragment, useState, type KeyboardEvent } from 'react'
import { Download } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  COST_GROUPS,
  CURRENCIES,
  DEFAULT_SETTINGS,
  defaultRate,
  estimateCost,
  estimateCsv,
  formatMoney,
} from '@/features/editor/costs/estimate'
import { SegmentedControl } from '@/features/editor/panels/fields/SegmentedControl'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
import { downloadBlob, fileSlug } from '@/lib/download'
import type { CostSettings } from '@/types/project'

/** A number input that commits on Enter or blur and reverts on Escape or bad input. */
function NumberInput({
  value,
  label,
  min = 0,
  max = 1_000_000_000,
  className,
  onCommit,
}: {
  value: number
  label: string
  min?: number
  max?: number
  className?: string
  onCommit: (value: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    const parsed = Number(draft.replace(',', '.'))
    setDraft(null)
    if (draft.trim() === '' || !Number.isFinite(parsed)) return
    const clamped = Math.min(max, Math.max(min, parsed))
    if (clamped !== value) onCommit(clamped)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      commit()
      event.currentTarget.blur()
    } else if (event.key === 'Escape') {
      // Revert; don't close the dialog.
      event.stopPropagation()
      setDraft(null)
      event.currentTarget.blur()
    }
  }
  return (
    <Input
      aria-label={label}
      inputMode="decimal"
      autoComplete="off"
      className={className}
      value={draft ?? String(value)}
      onFocus={(event) => {
        setDraft(String(value))
        event.currentTarget.select()
      }}
      onChange={(event) => {
        setDraft(event.target.value)
      }}
      onBlur={commit}
      onKeyDown={onKeyDown}
    />
  )
}

function formatQuantity(quantity: number, unit: string) {
  return unit === 'each' ? String(quantity) : `${quantity.toFixed(1)} ${unit}`
}

/** Rough building and furnishing cost from the plan, with editable prices. */
export function CostDialog() {
  const api = useEditorStoreApi()
  const open = useEditorStore((s) => s.dialog === 'costs')
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) api.getState().closeDialog()
      }}
    >
      <DialogContent className="sm:max-w-3xl">{open ? <CostEstimateView /> : null}</DialogContent>
    </Dialog>
  )
}

function CostEstimateView() {
  const api = useEditorStoreApi()
  const { floors, floorId, costs, title } = useEditorStore(
    useShallow((s) => ({
      floors: s.document.floors,
      floorId: s.floorId,
      costs: s.document.costs,
      title: s.title,
    })),
  )
  const [scope, setScope] = useState<'all' | 'current'>('all')
  const settings = costs ?? DEFAULT_SETTINGS
  const included = scope === 'all' ? floors : floors.filter((f) => f.id === floorId)
  const estimate = estimateCost(included, settings)
  const money = (amount: number) => formatMoney(amount, settings.currency)

  const save = (patch: Partial<CostSettings>) => {
    api.getState().setCostSettings({ ...settings, ...patch })
  }
  const setPrice = (id: string, price: number) => {
    const { [id]: _old, ...rest } = settings.rates
    // Back to the default price: forget the override.
    save({ rates: price === defaultRate(id) ? rest : { ...rest, [id]: price } })
  }
  const custom = Object.keys(settings.rates).length > 0

  return (
    <>
      <DialogHeader>
        <DialogTitle>Cost estimate</DialogTitle>
        <DialogDescription>
          A rough estimate from the plan. The default prices are examples; enter your own and
          they’re saved with the project.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-wrap items-end gap-4">
        {floors.length > 1 ? (
          <SegmentedControl
            id="cost-scope"
            label="Floors"
            value={scope}
            options={[
              { value: 'all', label: 'All floors' },
              { value: 'current', label: 'This floor' },
            ]}
            onChange={setScope}
          />
        ) : null}
        <label className="space-y-1.5 text-xs text-muted-foreground">
          <span className="block">Currency</span>
          <select
            value={settings.currency}
            onChange={(event) => {
              save({ currency: event.target.value })
            }}
            className="h-8 rounded-md border bg-background px-2 text-sm text-foreground"
          >
            {CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </label>
        <div className="space-y-1.5 text-xs text-muted-foreground">
          <span className="block" aria-hidden="true">
            Contingency %
          </span>
          <NumberInput
            label="Contingency percent"
            value={settings.contingency}
            max={100}
            className="h-8 w-20 text-sm"
            onCommit={(contingency) => {
              save({ contingency })
            }}
          />
        </div>
      </div>

      {estimate.lines.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          Nothing to price yet. Draw walls and rooms, add doors and windows, or place furniture.
        </p>
      ) : (
        <div className="max-h-[50vh] overflow-y-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
              <tr className="border-b">
                <th scope="col" className="px-3 py-2 text-left font-medium">
                  Item
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Quantity
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Unit price
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {COST_GROUPS.map((group) => {
                const lines = estimate.lines.filter((line) => line.group === group.id)
                if (lines.length === 0) return null
                return (
                  <Fragment key={group.id}>
                    <tr className="bg-muted/40">
                      <th
                        scope="rowgroup"
                        colSpan={3}
                        className="px-3 py-1.5 text-left text-xs font-medium"
                      >
                        {group.label}
                      </th>
                      <td className="px-3 py-1.5 text-right text-xs font-medium tabular-nums">
                        {money(estimate.groupTotals[group.id])}
                      </td>
                    </tr>
                    {lines.map((line) => (
                      <tr key={line.id} className="border-t">
                        <th scope="row" className="px-3 py-1 text-left font-normal">
                          {line.label}
                        </th>
                        <td className="px-3 py-1 text-right tabular-nums">
                          {formatQuantity(line.quantity, line.unit)}
                        </td>
                        <td className="px-3 py-1 text-right">
                          <span className="inline-flex items-center gap-1">
                            <NumberInput
                              label={`Price per ${line.unit === 'each' ? 'item' : line.unit}: ${line.label}`}
                              value={line.price}
                              className={`h-7 w-24 text-right text-sm tabular-nums ${line.custom ? 'border-primary/60' : ''}`}
                              onCommit={(price) => {
                                setPrice(line.id, price)
                              }}
                            />
                            <span className="w-8 text-left text-xs text-muted-foreground">
                              {line.unit === 'each' ? '' : `/${line.unit}`}
                            </span>
                          </span>
                        </td>
                        <td className="px-3 py-1 text-right tabular-nums">{money(line.total)}</td>
                      </tr>
                    ))}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <dl className="ml-auto grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Subtotal</dt>
        <dd className="text-right tabular-nums">{money(estimate.subtotal)}</dd>
        <dt className="text-muted-foreground">Contingency ({estimate.contingencyPercent}%)</dt>
        <dd className="text-right tabular-nums">{money(estimate.contingency)}</dd>
        <dt className="font-medium">Estimated total</dt>
        <dd className="text-right text-base font-semibold tabular-nums">{money(estimate.total)}</dd>
      </dl>

      <DialogFooter>
        {custom ? (
          <Button
            type="button"
            variant="ghost"
            className="sm:mr-auto"
            onClick={() => {
              save({ rates: {} })
            }}
          >
            Reset prices
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          disabled={estimate.lines.length === 0}
          onClick={() => {
            const csv = estimateCsv(estimate, settings.currency)
            downloadBlob(
              new Blob([csv], { type: 'text/csv;charset=utf-8' }),
              `${fileSlug(title)}-cost-estimate.csv`,
            )
          }}
        >
          <Download data-icon="inline-start" />
          Download CSV
        </Button>
        <Button
          type="button"
          onClick={() => {
            api.getState().closeDialog()
          }}
        >
          Done
        </Button>
      </DialogFooter>
    </>
  )
}
