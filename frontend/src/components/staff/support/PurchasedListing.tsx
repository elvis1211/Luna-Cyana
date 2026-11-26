import { useEffect, useState } from 'react'
import { Icon } from '../../common/Icon'
import { formatDong } from '../../../utils/format'
import { NEW_TAB } from '../../../utils/legalPaths'
import type { ComplaintListing } from '../../../types/support'

const card = 'rounded-2xl border border-white/5 bg-luna-surface'

/**
 * Sản phẩm người mua đã mua (bản chụp lúc đặt trên đơn), đặt cạnh minh chứng để CSKH đối chiếu:
 * ảnh và mô tả lúc bán, tình trạng, thương hiệu/serial, giá, nguồn mua; hàng Premium kèm ảnh kho Luna Cyana.
 */
export function PurchasedListing({ listing }: { listing: ComplaintListing }) {
  const photos = [
    ...listing.images.map((url, i) => ({ url, caption: `Ảnh lúc bán ${i + 1}` })),
    ...listing.warehouse_photos.map((url, i) => ({ url, caption: `Ảnh kho Luna Cyana ${i + 1}` })),
  ]
  const [open, setOpen] = useState<number | null>(null)

  useEffect(() => {
    if (open == null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null)
      if (e.key === 'ArrowRight') setOpen((i) => (i == null ? i : (i + 1) % photos.length))
      if (e.key === 'ArrowLeft') setOpen((i) => (i == null ? i : (i - 1 + photos.length) % photos.length))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, photos.length])

  const auction = listing.source_type === 'AUCTION'
  const sourceHref = auction && listing.auction_id ? `/dau-gia/${encodeURIComponent(listing.auction_id)}` : null
  const facts: [string, string | null][] = [
    ['Tình trạng khi bán', listing.condition],
    ['Thương hiệu', listing.brand],
    ['Số serial', listing.serial_number],
    [auction ? 'Giá chốt phiên' : 'Giá mua', formatDong(listing.unit_price)],
  ]

  return (
    <section aria-labelledby="listing-title" className={`${card} p-5 sm:p-6`}>
      <h2 id="listing-title" className="flex flex-wrap items-center justify-between gap-2 text-lg font-bold text-luna-text">
        <span className="flex items-center gap-2"><Icon name="storefront" className="text-xl text-luna-primary" /> Sản phẩm người mua đã mua</span>
        <span className="text-xs font-normal text-luna-muted">
          {listing.from_snapshot ? 'Bản lúc đặt hàng, không theo chỉnh sửa sau đó' : 'Ảnh hiện tại của sản phẩm (đơn cũ chưa lưu bản lúc đặt)'}
        </span>
      </h2>

      <div className="mt-4 flex flex-col gap-1">
        <p className="font-semibold text-luna-text">{listing.product_name}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-luna-body">
          <span className="rounded-md bg-white/5 px-2 py-0.5">{auction ? `Đấu giá${listing.auction_id ? ` · ${listing.auction_id}` : ''}` : 'Mua trên sàn'}</span>
          {listing.ordered_at && <span>Đặt lúc {new Date(listing.ordered_at).toLocaleString('vi-VN')}</span>}
          {sourceHref && <a href={sourceHref} {...NEW_TAB} className="inline-flex items-center gap-1 text-luna-primary hover:underline">Mở trang phiên<Icon name="open_in_new" className="text-sm" /></a>}
        </p>
      </div>

      {photos.length > 0 ? (
        <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {photos.map((p, i) => (
            <li key={`${p.url}-${i}`}>
              <button type="button" onClick={() => setOpen(i)} className="group block w-full overflow-hidden rounded-xl border border-white/10 bg-luna-bg text-left hover:border-luna-primary/50">
                <span className="relative block aspect-[4/3]">
                  <img src={p.url} alt="" className="size-full object-cover transition group-hover:scale-105"
                    onError={(e) => { e.currentTarget.style.visibility = 'hidden' }} />
                </span>
                <span className={`block truncate px-2.5 py-2 text-xs ${i >= listing.images.length ? 'text-luna-warning' : 'text-luna-text'}`}>{p.caption}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-luna-muted">Không có ảnh sản phẩm.</p>
      )}

      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
        {facts.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="rounded-xl border border-white/5 bg-luna-bg/60 px-4 py-3">
            <dt className="text-xs text-luna-muted">{k}</dt>
            <dd className="mt-0.5 font-semibold text-luna-text">{v}</dd>
          </div>
        ))}
      </dl>
      {listing.description && (
        <div className="mt-3 rounded-xl border border-white/5 bg-luna-bg/60 px-4 py-3">
          <p className="text-xs text-luna-muted">Mô tả lúc bán</p>
          <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-luna-body">{listing.description}</p>
        </div>
      )}

      {open != null && photos[open] && (
        <div role="dialog" aria-modal="true" aria-label="Xem ảnh sản phẩm" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-luna-scrim/90 p-4" onClick={() => setOpen(null)}>
          <img src={photos[open].url} alt="" className="max-h-[80vh] max-w-full rounded-xl object-contain" onClick={(e) => e.stopPropagation()} />
          <p className="text-sm text-luna-text">{photos[open].caption} · {open + 1}/{photos.length} (← → để chuyển, Esc để đóng)</p>
          <button type="button" aria-label="Đóng" onClick={() => setOpen(null)} className="absolute right-4 top-4 grid size-10 place-items-center rounded-full bg-luna-surface text-luna-text hover:text-luna-primary">
            <Icon name="close" className="text-2xl" />
          </button>
        </div>
      )}
    </section>
  )
}
