import { useEffect, useState } from 'react'
import { Icon } from '../common/Icon'
import { ProductImage } from '../common/ProductImage'

export interface LotImage {
  url: string
  caption: string
}

/** Ảnh lớn: tải lỗi (link hỏng, file bị xoá) thì hiện khung giữ chỗ thay vì biểu tượng ảnh vỡ */
function MainImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <span role="img" aria-label={`${alt} (ảnh chưa tải được)`} className="absolute inset-0 grid place-items-center bg-luna-card text-center text-luna-body">
        <span>
          <Icon name="image_not_supported" className="text-5xl! text-luna-muted" />
          <span className="mt-2 block text-xs">Ảnh chưa tải được</span>
        </span>
      </span>
    )
  }
  return <img src={src} alt={alt} onError={() => setFailed(true)} className="absolute inset-0 size-full object-cover" />
}

/** Ảnh sản phẩm do seller cung cấp: ảnh lớn (bấm để xem toàn màn hình) + hàng thumbnail. */
export function LotGallery({ images, title }: { images: LotImage[]; title: string }) {
  const [index, setIndex] = useState(0)
  const [fullscreen, setFullscreen] = useState(false)
  const image = images[index]
  const total = images.length

  useEffect(() => {
    if (!fullscreen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false)
      if (e.key === 'ArrowRight') setIndex((i) => (i + 1) % total)
      if (e.key === 'ArrowLeft') setIndex((i) => (i - 1 + total) % total)
    }
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = overflow
      document.removeEventListener('keydown', onKey)
    }
  }, [fullscreen, total])

  if (!image) {
    return (
      <div className="grid aspect-[16/10] place-items-center rounded-luna border border-luna-line bg-luna-card text-center text-luna-body sm:aspect-[4/3]">
        <div>
          <Icon name="image" className="text-5xl!" />
          <p className="mt-2 text-xs">Chưa có ảnh</p>
        </div>
      </div>
    )
  }

  return (
    <section aria-label="Hình ảnh" className="flex flex-col gap-3">
      <button
        type="button"
        onClick={() => setFullscreen(true)}
        aria-label="Xem toàn màn hình"
        className="relative block aspect-[16/10] cursor-zoom-in overflow-hidden rounded-xl border border-luna-line bg-luna-card sm:aspect-[4/3]"
      >
        <MainImage key={image.url} src={image.url} alt={image.caption || title} />
        {total > 1 && (
          <span className="absolute bottom-3 right-3 rounded-full bg-black/65 px-2.5 py-1 text-xs text-white">
            {index + 1} / {total}
          </span>
        )}
      </button>

      {total > 1 && (
        <div className="grid grid-cols-5 gap-2">
          {images.map((img, i) => (
            <button
              key={`${img.url}-${i}`}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Ảnh ${i + 1}`}
              aria-pressed={i === index}
              className={`relative aspect-square overflow-hidden rounded-lg border transition ${i === index ? 'border-luna-primary' : 'border-luna-line opacity-70 hover:opacity-100'}`}
            >
              <ProductImage src={img.url} alt="" />
            </button>
          ))}
        </div>
      )}

      {fullscreen && (
        <div role="dialog" aria-modal="true" aria-label="Xem ảnh" onClick={() => setFullscreen(false)} className="fixed inset-0 z-50 grid grid-cols-[minmax(0,1fr)] place-items-center bg-black/95 p-4 sm:p-10 transition-opacity duration-200 ease-luna-out starting:opacity-0">
          <button type="button" autoFocus onClick={() => setFullscreen(false)} aria-label="Đóng" className="absolute right-4 top-4 grid size-11 place-items-center rounded-full border border-white/15 bg-luna-card text-white transition hover:border-luna-primary">
            <Icon name="close" className="text-2xl!" />
          </button>
          <img src={image.url} alt={image.caption || title} onClick={(e) => e.stopPropagation()} className="max-h-full max-w-full object-contain transition-[opacity,scale] duration-200 ease-luna-out starting:opacity-0 motion-safe:starting:scale-96" />
        </div>
      )}
    </section>
  )
}
