import { Icon } from '../common/Icon'
import { ProductImage } from '../common/ProductImage'
import { bidIncrementFor } from '../../utils/bidIncrement'
import { formatVnd } from '../../utils/format'
import { PreviewValue } from './EditorFormElements'
import { amount, type FormState, type InventoryItem } from './editorTypes'

interface SaleroomPreviewAsideProps {
  selectedProduct: InventoryItem | null
  productImages: string[]
  activeImageIndex: number
  onSelectImageIndex: (index: number) => void
  form: FormState
  editing: boolean
}

export function SaleroomPreviewAside({
  selectedProduct,
  productImages,
  activeImageIndex,
  onSelectImageIndex,
  form,
  editing,
}: SaleroomPreviewAsideProps) {
  return (
    <aside className="space-y-4 xl:sticky xl:top-24">
      <section className="overflow-hidden rounded-xl border border-zinc-800 bg-[#111a2e]">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-xs font-semibold uppercase tracking-wider">
          <span className="inline-flex items-center gap-2 text-stone-300">
            <Icon name="visibility" className="text-[#e8a92e]" /> Saleroom Preview
          </span>
          <span className="text-[#e8a92e]">{editing ? 'Edit Mode' : 'Live Preview'}</span>
        </div>

        <div className="p-4">
          {selectedProduct ? (
            <div>
              {/* Khung ảnh chính lớn */}
              <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-neutral-950 border border-zinc-800">
                <ProductImage
                  src={productImages[activeImageIndex] ?? selectedProduct.imageUrl}
                  alt={selectedProduct.productName}
                />
                <span className="absolute left-3 top-3 rounded bg-black/75 px-2 py-1 text-xs font-semibold uppercase text-[#e8a92e] backdrop-blur-xs">
                  {activeImageIndex === 0 ? 'Primary Photo' : `Angle ${activeImageIndex + 1} of ${productImages.length}`}
                </span>
              </div>

              {/* Khay hiển thị ảnh phụ (chỉ hiển thị khi có ảnh phụ) */}
              {productImages.length > 1 && (
                <div className="mt-3">
                  <div className="flex items-center justify-between text-xs text-stone-400 mb-1.5">
                    <span>All Product Photos ({productImages.length})</span>
                    <span className="text-xs text-stone-500">Click photo to view angle</span>
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {productImages.map((imgUrl, idx) => (
                      <button
                        type="button"
                        key={idx}
                        onClick={() => onSelectImageIndex(idx)}
                        className={`relative size-14 shrink-0 overflow-hidden rounded-md border-2 transition ${
                          idx === activeImageIndex
                            ? 'border-[#e8a92e] shadow-sm'
                            : 'border-zinc-800 opacity-60 hover:opacity-100 hover:border-zinc-600'
                        }`}
                      >
                        <ProductImage src={imgUrl} alt={`Photo angle ${idx + 1}`} />
                        {idx === 0 && (
                          <span className="absolute bottom-0 inset-x-0 bg-neutral-950/80 py-0.5 text-xs font-bold text-center text-[#e8a92e] uppercase">
                            Main
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Chi tiết phiên */}
              <p className="mt-4 text-xs font-semibold uppercase tracking-[0.18em] text-[#e8a92e]">
                {selectedProduct.categoryName || selectedProduct.categoryId}
              </p>
              <h2 className="mt-1 font-display text-2xl leading-tight text-stone-100">
                {form.title || selectedProduct.productName}
              </h2>
              <p className="mt-2 line-clamp-3 text-xs leading-5 text-stone-400">
                {form.description || selectedProduct.description || 'No item description provided.'}
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <PreviewValue
                  label="Starting bid"
                  value={form.startingPrice ? formatVnd(amount(form.startingPrice)) : '—'}
                />
                <PreviewValue
                  label="Bid increment"
                  value={amount(form.startingPrice) > 0 ? formatVnd(bidIncrementFor(amount(form.startingPrice))) : '—'}
                />
              </div>

              {form.buyNow && amount(form.buyNow) > 0 && (
                <div className="mt-2 rounded-md bg-neutral-950 p-2.5 text-xs text-stone-300">
                  <span className="text-stone-500 text-xs uppercase block">Buy now price</span>
                  <span className="font-semibold text-[#e8a92e]">{formatVnd(amount(form.buyNow))}</span>
                </div>
              )}

              <div className="mt-3 rounded-md bg-neutral-950 p-3 text-xs text-stone-400">
                <div className="flex items-start gap-2">
                  <Icon name="schedule" className="mt-0.5 text-[#e8a92e]" />
                  <div>
                    <div>
                      Opens: <span className="text-stone-200">{form.startDate} at {form.startClock}</span>
                    </div>
                    <div className="mt-1">
                      Closes: <span className="text-stone-200">{form.endDate} at {form.endClock}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Trạng thái chưa chọn sản phẩm nào */
            <div className="flex flex-col items-center justify-center py-12 text-center text-stone-500">
              <div className="grid size-14 place-items-center rounded-full bg-neutral-900 border border-zinc-800 text-[#e8a92e]/70 mb-3">
                <Icon name="inventory_2" className="text-2xl" />
              </div>
              <p className="text-sm font-medium text-stone-300">No Item Selected</p>
              <p className="mt-1 max-w-[240px] text-xs text-stone-500">
                Select 1 product from your inventory on the left to preview images and auction details.
              </p>
            </div>
          )}
        </div>
      </section>
    </aside>
  )
}
