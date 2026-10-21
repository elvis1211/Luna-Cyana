import { useEffect, useState, type MouseEvent } from 'react'
import { pad2 } from '../../utils/format'
import { Icon } from '../common/Icon'
import { ProductImage } from '../common/ProductImage'

export interface LotPlate {
  url: string
  caption: string
}

const LOUPE_SCALE = 2.2

/**
 * Bộ ảnh lưu trữ của lot: ảnh lớn (kính lúp khi rê chuột, xem toàn màn hình) + hàng thumbnail "PL. 01 …".
 */
export function LotGallery({ plates, title }: { plates: LotPlate[]; title: string }) {
  const [index, setIndex] = useState(0)
  const [loupe, setLoupe] = useState(false)
  const [origin, setOrigin] = useState('50% 50%')
  const [fullscreen, setFullscreen] = useState(false)
  const plate = plates[index]
  const total = plates.length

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

  const moveLoupe = (e: MouseEvent<HTMLDivElement>) => {
    if (!loupe) return
    const r = e.currentTarget.getBoundingClientRect()
    setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`)
  }

  if (!plate) {
    return (
      <div className="grid aspect-[13/8] place-items-center rounded-[3px] border border-white/10 bg-[#181818] text-center text-(--nx-text-faint)">
        <div>
          <Icon name="image" className="text-5xl!" />
          <p className="mt-2 text-xs">No archival plates available</p>
        </div>
      </div>
    )
  }

  return (
    <section aria-label="Archival plates" className="rounded-[3px] border border-white/10 bg-[#181818] p-2">
      <div
        onMouseMove={moveLoupe}
        onMouseLeave={() => setOrigin('50% 50%')}
        className={`relative aspect-[13/8] overflow-hidden bg-linear-to-br from-(--nx-surface-high) to-(--nx-neutral) ${loupe ? 'cursor-zoom-in' : ''}`}
      >
        <img
          key={plate.url + index}
          src={plate.url}
          alt={`${title} — ${plate.caption}`}
          style={loupe ? { transform: `scale(${LOUPE_SCALE})`, transformOrigin: origin } : undefined}
          className="absolute inset-0 size-full object-cover object-center transition-transform duration-200 ease-out"
        />

        <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
          <span className="flex h-[26px] items-center rounded-[2px] border border-white/20 bg-black/65 px-3 text-xs font-medium uppercase tracking-[0.04em] text-white backdrop-blur-sm">
            Plate {pad2(index + 1)}: {plate.caption}
          </span>
          <span className="flex h-[26px] items-center rounded-[2px] border border-(--nx-primary)/70 bg-black/65 px-2 text-xs text-(--nx-secondary) backdrop-blur-sm">
            {index + 1} of {total} Archival Plates
          </span>
        </div>

        <div className="absolute bottom-4 right-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLoupe((v) => !v)}
            aria-pressed={loupe}
            className={`flex h-[30px] items-center gap-1.5 rounded-[2px] border px-3 text-xs font-medium uppercase tracking-[0.04em] backdrop-blur-sm transition ${loupe ? 'border-(--nx-primary) bg-(--nx-secondary) text-(--nx-on-primary)' : 'border-white/10 bg-black/75 text-white hover:border-white/40'}`}
          >
            <Icon name="zoom_in" className="text-[15px]!" /> High-res loupe
          </button>
          <button
            type="button"
            onClick={() => setFullscreen(true)}
            aria-label="View fullscreen"
            className="grid size-[30px] place-items-center rounded-[2px] border border-white/10 bg-black/75 text-white backdrop-blur-sm transition hover:border-white/40"
          >
            <Icon name="fullscreen" className="text-lg!" />
          </button>
        </div>
      </div>

      {total > 1 && (
        <div className="mt-4 grid grid-cols-5 gap-2 sm:gap-4">
          {plates.map((p, i) => (
            <button
              key={`${p.url}-${i}`}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Plate ${i + 1}: ${p.caption}`}
              aria-pressed={i === index}
              className={`flex min-w-0 flex-col rounded-[2px] border bg-[#1b1b1b] p-1 text-left transition ${i === index ? 'border-white/25' : 'border-white/10 opacity-80 hover:border-white/25 hover:opacity-100'}`}
            >
              <span className="relative block aspect-[129/137] overflow-hidden bg-linear-to-br from-(--nx-surface-high) to-(--nx-neutral)">
                <ProductImage src={p.url} alt="" />
              </span>
              <span className={`hidden truncate px-0.5 pb-1 pt-3 text-[11px] uppercase tracking-[0.02em] sm:block ${i === index ? 'text-white' : 'text-(--nx-text-subtle)'}`}>
                Pl. {pad2(i + 1)} {p.caption}
              </span>
            </button>
          ))}
        </div>
      )}

      {fullscreen && (
        <div role="dialog" aria-modal="true" aria-label="Archival plate viewer" onClick={() => setFullscreen(false)} className="fixed inset-0 z-50 grid place-items-center bg-black/95 p-4 sm:p-10">
          <button type="button" autoFocus onClick={() => setFullscreen(false)} aria-label="Close viewer" className="absolute right-4 top-4 grid size-11 place-items-center rounded-full border border-white/15 bg-(--nx-surface) text-white transition hover:border-(--nx-primary) hover:text-(--nx-primary)">
            <Icon name="close" className="text-2xl!" />
          </button>
          <img src={plate.url} alt={`${title} — ${plate.caption}`} onClick={(e) => e.stopPropagation()} className="max-h-full max-w-full object-contain" />
          <span className="absolute bottom-5 rounded-full bg-(--nx-surface) px-4 py-2 text-xs text-(--nx-text-muted)">
            Plate {pad2(index + 1)} · {plate.caption} · {index + 1} / {total}
          </span>
        </div>
      )}
    </section>
  )
}
