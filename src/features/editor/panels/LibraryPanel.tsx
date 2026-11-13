import { useDeferredValue, useState, type DragEvent } from 'react'
import { PackageSearch, Search, Sofa, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  CATALOG_CATEGORIES,
  searchCatalog,
  type CatalogCategoryId,
  type CatalogItem,
} from '@/features/editor/catalog/catalog'
import { FURNITURE_DRAG_TYPE, setDraggedCatalogItem } from '@/features/editor/catalog/catalogDrag'
import { PanelHeader } from '@/features/editor/components/PanelHeader'
import { FurnitureIcon } from '@/features/editor/panels/library/FurnitureIcon'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
import { snapToGrid } from '@/features/editor/utils/snapping'
import { formatLength } from '@/features/editor/utils/units'
import { cn } from '@/lib/utils'
import type { Unit } from '@/types/project'

function CategoryFilter({
  value,
  onChange,
}: {
  value: CatalogCategoryId | null
  onChange: (value: CatalogCategoryId | null) => void
}) {
  const options = [{ id: null, label: 'All' }, ...CATALOG_CATEGORIES]
  return (
    <div role="radiogroup" aria-label="Category" className="flex flex-wrap gap-1">
      {options.map((option) => {
        const checked = option.id === value
        return (
          <button
            key={option.id ?? 'all'}
            type="button"
            role="radio"
            aria-checked={checked}
            onClick={() => {
              onChange(option.id)
            }}
            className={cn(
              'rounded-full border px-2 py-0.5 text-xs transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              checked
                ? 'border-primary bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

function LibraryItem({
  item,
  unit,
  onAdd,
}: {
  item: CatalogItem
  unit: Unit
  onAdd: (item: CatalogItem) => void
}) {
  const onDragStart = (event: DragEvent<HTMLButtonElement>) => {
    event.dataTransfer.setData(FURNITURE_DRAG_TYPE, item.id)
    event.dataTransfer.setData('text/plain', item.name)
    event.dataTransfer.effectAllowed = 'copy'
    setDraggedCatalogItem(item.id)
  }
  return (
    <li>
      <button
        type="button"
        draggable
        onDragStart={onDragStart}
        onDragEnd={() => {
          setDraggedCatalogItem(null)
        }}
        onClick={() => {
          onAdd(item)
        }}
        title={`${item.name}: drag onto the plan or click to add`}
        className="group flex w-full flex-col items-center gap-1 rounded-lg border bg-background p-2 text-center transition-colors outline-none hover:border-primary/60 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
      >
        <span className="grid h-14 w-full place-items-center rounded-md bg-muted/60 p-1.5 group-hover:bg-background">
          <FurnitureIcon item={item} className="size-full" />
        </span>
        <span className="w-full truncate text-xs font-medium">{item.name}</span>
        <span className="w-full truncate text-[0.6875rem] text-muted-foreground">
          {formatLength(item.width, unit)} × {formatLength(item.depth, unit)}
        </span>
      </button>
    </li>
  )
}

/** Left sidebar: searchable furniture catalog; drag items onto the plan or click to add. */
export function LibraryPanel() {
  const api = useEditorStoreApi()
  const unit = useEditorStore((s) => s.data.unit)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<CatalogCategoryId | null>(null)
  const deferredQuery = useDeferredValue(query)
  const items = searchCatalog(deferredQuery, category)

  /** Adds the item in the middle of the 2D view. */
  const addItem = (item: CatalogItem) => {
    const { viewport, canvasSize, settings } = api.getState()
    let point = {
      x: (canvasSize.width / 2 - viewport.x) / viewport.scale,
      y: (canvasSize.height / 2 - viewport.y) / viewport.scale,
    }
    if (settings.snapToGrid) point = snapToGrid(point, settings.gridSize)
    api.getState().addFurniture(item.id, point)
  }

  return (
    <aside aria-labelledby="library-panel-title" className="flex min-h-0 flex-col border-r bg-card">
      <PanelHeader id="library-panel-title" icon={Sofa} title="Library" />
      <div className="space-y-2 border-b p-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
            }}
            placeholder="Search furniture"
            aria-label="Search furniture"
            className="h-8 pr-7 pl-7 text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery('')
              }}
              className="absolute top-1/2 right-1.5 grid size-5 -translate-y-1/2 place-items-center rounded text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
        <CategoryFilter value={category} onChange={setCategory} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {items.length > 0 ? (
          <ul aria-label="Furniture" className="grid grid-cols-2 gap-2">
            {items.map((item) => (
              <LibraryItem key={item.id} item={item} unit={unit} onAdd={addItem} />
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
            <PackageSearch className="size-6" aria-hidden="true" />
            <p>Nothing matches “{query}”.</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setQuery('')
                setCategory(null)
              }}
            >
              Show all items
            </Button>
          </div>
        )}
      </div>
      <p className="border-t p-3 text-xs text-muted-foreground">
        Drag onto the plan, or click to add in the middle of the view.
      </p>
    </aside>
  )
}
