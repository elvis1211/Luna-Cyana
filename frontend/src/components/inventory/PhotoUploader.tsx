import { useRef, useState } from 'react'
import { Icon } from '../common/Icon'
import { MAX_PHOTO_MB, MAX_PHOTOS, PHOTO_ACCEPT } from '../../utils/photos'
import type { Photo } from '../../utils/photos'

interface PhotoUploaderProps {
  photos: Photo[]
  error?: string | null
  disabled?: boolean
  onAdd: (files: File[]) => void
  onRemove: (id: string) => void
  /** Đưa ảnh lên đầu danh sách — ảnh đầu tiên luôn là ảnh chính (đúng quy ước của API upload) */
  onSetPrimary: (id: string) => void
}

export function PhotoUploader({ photos, error, disabled, onAdd, onRemove, onSetPrimary }: PhotoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const openPicker = () => {
    if (!disabled) inputRef.current?.click()
  }

  return (
    <section className="rounded-xl border border-zinc-800/60 bg-stone-900 p-6 sm:p-8">
      <div className="mb-3 flex items-start justify-between gap-4">
        <h2 className="font-display text-3xl text-stone-100">
          Item Photos <span className="text-amber-300">*</span>
        </h2>
        <span className="rounded-xs border border-amber-300/30 bg-amber-300/10 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-amber-300">
          Mandatory
        </span>
      </div>
      <p className="mb-8 max-w-md font-light leading-relaxed text-stone-400">
        Upload up to {MAX_PHOTOS} photos ({MAX_PHOTO_MB}MB each) showcasing front, back, hallmarks, and condition details.
        The first photo is used as the primary cover.
      </p>

      {/* Dropzone */}
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label="Add photos"
        aria-disabled={disabled}
        aria-describedby="photo-formats"
        data-invalid={error ? '' : undefined}
        onClick={openPicker}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            openPicker()
          }
        }}
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          if (!disabled) onAdd(Array.from(e.dataTransfer.files))
        }}
        className={`group flex cursor-pointer flex-col items-center rounded-xl border border-dashed bg-stone-950/50 px-4 py-14 text-center transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 aria-disabled:cursor-not-allowed aria-disabled:opacity-60 ${
          dragging ? 'border-amber-300 bg-amber-300/5' : error ? 'border-red-300/50' : 'border-zinc-700 hover:border-amber-300/50'
        }`}
      >
        <div className="mb-6 grid size-16 place-items-center rounded-xl border border-zinc-800 bg-stone-900 transition group-hover:border-amber-300/50">
          <Icon name="cloud_upload" className="text-3xl text-amber-300" />
        </div>
        <p className="mb-2 text-xl text-stone-200">Drag and drop images here</p>
        <p className="font-light text-stone-400">
          or <span className="text-amber-300 underline underline-offset-4">Browse Files</span>
        </p>
        <p id="photo-formats" className="mt-8 text-[11px] uppercase tracking-[0.15em] text-neutral-500">
          Supports JPG, PNG, WEBP, TIFF • up to {MAX_PHOTOS} photos, {MAX_PHOTO_MB}MB each
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={PHOTO_ACCEPT}
          tabIndex={-1}
          className="sr-only"
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            onAdd(Array.from(e.target.files ?? []))
            e.target.value = '' // cho phép chọn lại cùng một file
          }}
        />
      </div>
      {error && (
        <p role="alert" className="mt-3 text-xs text-red-300">
          {error}
        </p>
      )}

      {/* Ảnh đã chọn */}
      {photos.length > 0 && (
        <>
          <h3 className="mb-5 mt-10 text-[11px] font-medium uppercase tracking-[0.2em] text-stone-500">
            Uploaded visual proofs ({photos.length}/{MAX_PHOTOS})
          </h3>
          <ul className="grid grid-cols-1 gap-5 min-[420px]:grid-cols-2">
            {photos.map((photo, index) => (
              <li key={photo.id} className="rounded-lg border border-zinc-800/60 bg-stone-950/60 p-3">
                <div className="group/photo relative aspect-square overflow-hidden rounded-md bg-gradient-to-br from-stone-800 to-stone-950">
                  {photo.previewUrl ? (
                    <img src={photo.previewUrl} alt={photo.file.name} className="absolute inset-0 size-full object-cover" />
                  ) : (
                    <div className="absolute inset-0 grid place-items-center text-stone-500">
                      <Icon name="image" className="text-5xl" />
                    </div>
                  )}
                  {index === 0 && (
                    <span className="absolute left-2 top-2 rounded-xs bg-amber-300 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.15em] text-yellow-950">
                      Primary cover
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemove(photo.id)}
                    disabled={disabled}
                    aria-label={`Remove ${photo.file.name}`}
                    title="Remove photo"
                    className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-stone-950/80 text-stone-300 backdrop-blur-[6px] transition hover:bg-red-400/20 hover:text-red-300 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 disabled:opacity-50 lg:opacity-0 lg:group-hover/photo:opacity-100"
                  >
                    <Icon name="close" className="text-base" />
                  </button>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="truncate text-sm text-stone-300" title={photo.file.name}>
                    {photo.file.name}
                  </span>
                  {index === 0 ? (
                    <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.15em] text-amber-300">Primary</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSetPrimary(photo.id)}
                      disabled={disabled}
                      className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.15em] text-stone-500 transition hover:text-amber-300 disabled:opacity-50"
                    >
                      Set primary
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
