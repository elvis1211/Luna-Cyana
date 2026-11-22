import { useState } from 'react'
import { Icon } from '../../common/Icon'
import { reviewCard } from './reviewStyles'

const FALLBACK = 'linear-gradient(135deg, #1d7f8c 0%, #0a2537 45%, #43171d 100%)'

/** Ảnh có nền gradient dự phòng khi URL lỗi */
export function Photo({ url, alt, className }: { url: string; alt: string; className: string }) {
  const [broken, setBroken] = useState(false)
  if (broken) return <span aria-label={alt} role="img" className={className} style={{ background: FALLBACK }} />
  return <img src={url} alt={alt} onError={() => setBroken(true)} className={className} />
}

/** Ảnh hồ sơ: khung ảnh chính + hàng thumbnail. `dimmed` khi phiên đã khoá (chỉ còn ảnh chính, mờ). */
export function ReviewGallery({ images, title, dimmed = false }: { images: string[]; title: string; dimmed?: boolean }) {
  const [index, setIndex] = useState(0)
  const total = images.length
  const current = images[index]

  return (
    <section aria-label="Ảnh sản phẩm" className={reviewCard}>
      <div className="relative overflow-hidden rounded-lg border border-white/5 bg-luna-bg">
        {current ? (
          <Photo
            key={current}
            url={current}
            alt={`${title} — ảnh ${index + 1}`}
            className={`block aspect-[16/10] w-full object-contain ${dimmed ? 'opacity-60 saturate-50' : ''}`}
          />
        ) : (
          <div className="grid aspect-[16/10] place-items-center text-luna-muted">
            <div className="text-center">
              <Icon name="image" className="text-5xl!" />
              <p className="mt-2 text-xs">Chưa có ảnh</p>
            </div>
          </div>
        )}
        {current && !dimmed && (
          <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[0.6875rem] font-semibold text-luna-text backdrop-blur">
            {index === 0 ? 'Ảnh chính' : `Ảnh phụ ${index}`} ({index + 1}/{total})
          </span>
        )}
      </div>

      {total > 0 && !dimmed && (
        <div className="mt-4 flex items-center justify-between gap-4">
          <p className="shrink-0 text-xs text-luna-muted">
            {index + 1}/{total} ảnh
          </p>
          {total > 1 && (
            <ul className="no-scrollbar flex gap-2 overflow-x-auto">
              {images.map((url, i) => (
                <li key={`${url}-${i}`} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => setIndex(i)}
                    aria-label={`Xem ảnh ${i + 1}`}
                    aria-current={i === index}
                    className={`block size-14 overflow-hidden rounded-lg border-2 transition sm:size-16 ${
                      i === index ? 'border-luna-primary shadow-[0_0_12px_rgb(116_220_229/0.35)]' : 'border-transparent opacity-80 hover:opacity-100'
                    }`}
                  >
                    <Photo url={url} alt="" className="block size-full object-cover" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
