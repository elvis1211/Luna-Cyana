import { useMemo } from 'react'
import { Icon } from '../common/Icon'
import { ProductImage } from '../common/ProductImage'
import { formatVnd } from '../../utils/format'
import { SectionHeading } from './EditorFormElements'
import { sectionClass, type InventoryItem } from './editorTypes'

interface ProductSelectorStepProps {
  products: InventoryItem[]
  selectedProductId: string | null
  onSelectProduct: (product: InventoryItem) => void
  search: string
  onSearchChange: (query: string) => void
}

export function ProductSelectorStep({
  products,
  selectedProductId,
  onSelectProduct,
  search,
  onSearchChange,
}: ProductSelectorStepProps) {
  const visibleProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    const matching = products.filter((p) =>
      `${p.productName} ${p.productId} ${p.categoryName} ${p.categoryId}`.toLowerCase().includes(q),
    )
    return matching.sort((a, b) => {
      const aSel = a.productId === selectedProductId ? 1 : 0
      const bSel = b.productId === selectedProductId ? 1 : 0
      return bSel - aSel
    })
  }, [products, search, selectedProductId])

  return (
    <section className={sectionClass}>
      <SectionHeading
        step="1"
        title="Select 1 Item from Inventory"
        subtitle="Choose the specific product from your inventory to put up for auction."
      />

      <label className="mt-5 flex items-center gap-2 rounded-md border border-zinc-800 bg-neutral-950 px-3.5 py-3 text-stone-500">
        <Icon name="search" />
        <input
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search by product name or ID…"
          className="min-w-0 flex-1 bg-transparent text-sm text-stone-100 outline-none"
        />
        {search && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="text-stone-500 hover:text-stone-300"
            title="Clear search"
          >
            <Icon name="close" className="text-sm" />
          </button>
        )}
      </label>

      <div className="mt-4 max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
        {visibleProducts.map((product) => {
          const isSelected = selectedProductId === product.productId
          const isDisabled = product.hasActiveAuction

          return (
            <div
              key={product.productId}
              className={`rounded-lg border transition ${
                isSelected
                  ? 'border-[#F2CA50] bg-[#F2CA50]/5 shadow-[0_0_15px_-3px_rgba(242,202,80,0.15)]'
                  : isDisabled
                    ? 'border-zinc-800/40 bg-neutral-900/40 opacity-60'
                    : 'border-zinc-800 hover:border-zinc-600 bg-neutral-950/60'
              }`}
            >
              <button
                type="button"
                disabled={isDisabled}
                onClick={() => onSelectProduct(product)}
                aria-pressed={isSelected}
                className="flex w-full items-center gap-4 p-3.5 text-left transition disabled:cursor-not-allowed"
              >
                {/* Thumbnail ảnh chính */}
                <div className="relative size-16 shrink-0 overflow-hidden rounded-md bg-neutral-900 border border-zinc-800">
                  <ProductImage src={product.imageUrl} alt={product.productName} />
                  {product.imageUrls.length > 1 && (
                    <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 text-[8px] font-semibold text-[#F2CA50]">
                      📷 {product.imageUrls.length}
                    </span>
                  )}
                </div>

                {/* Thông tin sản phẩm */}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-stone-100">
                    {product.productName}
                  </span>
                  <span className="mt-1 block text-xs text-stone-400">
                    {product.productId} · {product.categoryName || product.categoryId}
                  </span>
                  <span className="mt-1 flex items-center gap-2 text-xs">
                    {product.price > 0 && (
                      <span className="text-[#F2CA50] font-medium">{formatVnd(product.price)}</span>
                    )}
                    {isDisabled && (
                      <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300 font-medium">
                        In active auction
                      </span>
                    )}
                  </span>
                </span>

                {/* Icon chọn duy nhất (Radio) */}
                <Icon
                  name={isSelected ? 'radio_button_checked' : 'radio_button_unchecked'}
                  className={`text-2xl transition ${
                    isSelected ? 'text-[#F2CA50]' : isDisabled ? 'text-zinc-700' : 'text-stone-600'
                  }`}
                />
              </button>
            </div>
          )
        })}

        {!visibleProducts.length && (
          <p className="py-8 text-center text-sm text-stone-500">No matching inventory items found.</p>
        )}
      </div>
    </section>
  )
}
