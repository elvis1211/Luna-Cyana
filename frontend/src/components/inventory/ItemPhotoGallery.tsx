import { useEffect, useRef, useState } from 'react'
import { pad2 } from '../../utils/format'
import { Alert } from '../common/Alert'
import { Icon } from '../common/Icon'
import { ProductImage } from '../common/ProductImage'
import type { ProductImage as ItemImage } from '../../types/product'

const FADE_MS = 180

/**
 * Khung "Item Photos" của trang Item Details: ảnh lớn có hiệu ứng mờ khi đổi ảnh,
 * nút phóng to (lightbox, dùng ← → để chuyển ảnh, Esc để đóng) và hàng thumbnail.
 * `images` đã được sắp theo display_order, ảnh đầu tiên là ảnh chính.
 */
export function ItemPhotoGallery({
  images,
  title,
  error,
}: {
  images: ItemImage[]
  title: string
  /** Lỗi khi tải ảnh (phần thông tin sản phẩm vẫn hiển thị bình thường) */
  error?: string
}) {
  const total = images.length
  const [active, setActive] = useState(0) // thumbnail đang chọn (đổi ngay)
  const [shown, setShown] = useState(0) // ảnh đang hiển thị (đổi sau khi mờ đi)
  const [fading, setFading] = useState(false)
  const [zoomed, setZoomed] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  const select = (i: number) => {
    if (i === active) return
    setActive(i)
    setFading(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      setShown(i)
      setFading(false)
    }, FADE_MS)
  }

  // Lightbox: khoá cuộn trang, phím Esc / ← →
  useEffect(() => {
    if (!zoomed) return
    const move = (step: number) => {
      const next = (active + step + total) % total
      clearTimeout(timer.current)
      setFading(false)
      setActive(next)
      setShown(next)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomed(false)
      if (e.key === 'ArrowRight') move(1)
      if (e.key === 'ArrowLeft') move(-1)
    }
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = overflow
      document.removeEventListener('keydown', onKey)
    }
  }, [zoomed, active, total])

  const current = images[shown]

  return (
    <section
      aria-label="Item photos"
      className="self-start rounded-xl border border-zinc-800/60 bg-stone-900 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Icon name="image" className="text-[18px] text-amber-300" />
          <h2 className="text-[15px] font-semibold text-stone-100">Item Photos</h2>
        </div>
        <span className="rounded-md bg-neutral-800 px-2.5 py-1 text-xs font-medium text-stone-200 ring-1 ring-inset ring-white/5">
          {total} {total === 1 ? 'Photo' : 'Photos'} Uploaded
        </span>
      </div>

      {error && (
        <div className="mt-5">
          <Alert>Could not load photos. {error}</Alert>
        </div>
      )}

      {/* Ảnh lớn */}
      <figure className="relative mt-5 aspect-square overflow-hidden rounded-lg border border-zinc-800/60 bg-linear-to-br from-stone-800 to-stone-950">
        {current ? (
          <>
            <div className={`absolute inset-0 transition-opacity duration-200 motion-reduce:transition-none ${fading ? 'opacity-0' : 'opacity-100'}`}>
              <ProductImage key={current.image_url} src={current.image_url} alt={`${title} — photo ${shown + 1} of ${total}`} />
            </div>

            <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b from-black/80 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-linear-to-t from-black/80 to-transparent" />

            <figcaption className="absolute left-4 top-4 flex items-center gap-2">
              {shown === 0 && <span className="size-1.5 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]" />}
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-300">
                {shown === 0 ? 'Primary Cover Image' : `Gallery Asset ${pad2(shown + 1)}`}
              </span>
            </figcaption>

            <button
              type="button"
              onClick={() => setZoomed(true)}
              aria-label="Zoom image"
              className="absolute right-4 top-4 grid size-8 place-items-center rounded-md text-white/80 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-300"
            >
              <Icon name="zoom_in" className="text-[20px]" />
            </button>

            <span className="absolute bottom-3.5 right-4 rounded bg-black/45 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-stone-300 backdrop-blur-sm">
              Lot Asset • {pad2(shown + 1)}/{pad2(total)}
            </span>
          </>
        ) : (
          <div className="absolute inset-0 grid place-items-center text-center text-stone-500">
            <div>
              <Icon name="image" className="text-5xl" />
              <p className="mt-2 text-sm">No photos uploaded yet</p>
            </div>
          </div>
        )}
      </figure>

      {/* Thumbnails */}
      {total > 1 && (
        <div className="mt-4 grid grid-cols-4 gap-3" aria-label="Item photo gallery">
          {images.map((img, i) => (
            <button
              key={img.image_id}
              type="button"
              onClick={() => select(i)}
              aria-label={`Photo ${i + 1}${i === 0 ? ' — primary cover' : ''}`}
              aria-pressed={i === active}
              className={`relative aspect-square overflow-hidden rounded-lg border bg-black transition focus-visible:outline-2 focus-visible:outline-amber-300 ${
                i === active ? 'border-amber-300/75' : 'border-zinc-800/60 hover:border-neutral-500'
              }`}
            >
              <ProductImage src={img.image_url} alt="" />
              <span className={`absolute inset-x-0 bottom-0 h-[3px] bg-amber-300 transition-opacity ${i === active ? 'opacity-100' : 'opacity-0'}`} />
            </button>
          ))}
        </div>
      )}

      {/* Lightbox */}
      {zoomed && current && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          onClick={() => setZoomed(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-6 backdrop-blur-sm"
        >
          <img
            src={current.image_url}
            alt={`${title} — photo ${shown + 1} of ${total}`}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-[85vw] rounded-lg object-contain shadow-2xl"
          />
          <button
            type="button"
            autoFocus
            onClick={() => setZoomed(false)}
            aria-label="Close preview"
            className="absolute right-5 top-5 grid size-10 place-items-center rounded-lg border border-white/10 bg-white/5 text-white/80 transition hover:bg-white/15 hover:text-white"
          >
            <Icon name="close" className="text-2xl" />
          </button>
          <span className="absolute bottom-5 rounded-full bg-stone-900 px-4 py-2 text-xs text-stone-300">
            {shown + 1} / {total}
          </span>
        </div>
      )}
    </section>
  )
}
