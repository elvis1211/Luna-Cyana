import { useRef, useState } from 'react'
import { IMAGE_MAX, IMAGE_MIN } from '../../utils/reviewCriteria'
import { IMAGE_ACCEPT, IMAGE_MAX_MB, imageFileProblem } from '../../utils/productRules'
import { Icon } from '../common/Icon'
import { fromFile, releaseImage } from '../../utils/pickedImage'
import type { PickedImage } from '../../utils/pickedImage'

/** Chọn 3–10 ảnh JPEG/PNG/WebP/TIFF, tối đa 2MB mỗi ảnh (BR-INV-03). Ảnh đầu tiên là ảnh chính. */
export function ProductImagePicker({
  images,
  onChange,
  error,
  disabled,
}: {
  images: PickedImage[]
  onChange: (next: PickedImage[]) => void
  error?: string
  disabled?: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [rejected, setRejected] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)
  const full = images.length >= IMAGE_MAX

  function add(files: File[]) {
    const problems: string[] = []
    const accepted: PickedImage[] = []
    for (const file of files) {
      const problem = imageFileProblem(file)
      if (problem) problems.push(problem)
      else if (images.length + accepted.length >= IMAGE_MAX) problems.push(`${file.name}: đã đủ ${IMAGE_MAX} ảnh.`)
      else accepted.push(fromFile(file))
    }
    setRejected(problems)
    if (accepted.length) onChange([...images, ...accepted])
  }

  function remove(id: string) {
    const target = images.find((img) => img.id === id)
    if (target) releaseImage(target)
    onChange(images.filter((img) => img.id !== id))
  }

  function makePrimary(id: string) {
    const target = images.find((img) => img.id === id)
    if (target) onChange([target, ...images.filter((img) => img.id !== id)])
  }

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled && !full) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          if (!disabled && !full) add(Array.from(e.dataTransfer.files))
        }}
        className={`flex flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center transition ${
          dragging ? 'border-amber-300 bg-amber-300/[0.06]' : error ? 'border-red-400/70' : 'border-stone-700 bg-[#03111c]/60'
        }`}
      >
        <Icon name="add_photo_alternate" className="text-3xl! text-stone-500" />
        <p className="text-xs text-stone-400">
          Kéo thả hoặc{' '}
          <button
            type="button"
            disabled={disabled || full}
            onClick={() => inputRef.current?.click()}
            className="font-semibold text-amber-300 underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:text-stone-500"
          >
            chọn ảnh
          </button>
        </p>
        <p className="text-[0.6875rem] text-stone-500">
          {IMAGE_MIN}–{IMAGE_MAX} ảnh · JPEG, PNG, WebP, TIFF · tối đa {IMAGE_MAX_MB}MB/ảnh · ảnh đầu tiên là ảnh chính
        </p>
        <input
          ref={inputRef}
          type="file"
          accept={IMAGE_ACCEPT}
          multiple
          hidden
          onChange={(e) => {
            add(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
      </div>

      {images.length > 0 && (
        <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {images.map((img, index) => (
            <li key={img.id} className="group relative aspect-square overflow-hidden rounded-lg border border-white/5 bg-[#03111c]">
              {img.previewUrl ? (
                <img src={img.previewUrl} alt={`Ảnh ${index + 1}`} className="size-full object-cover" />
              ) : (
                <span className="grid size-full place-items-center p-2 text-center text-[0.625rem] text-stone-500">
                  {img.file?.name ?? 'Ảnh'}
                </span>
              )}
              {index === 0 ? (
                <span className="absolute left-1.5 top-1.5 rounded-full bg-amber-300 px-2 py-0.5 text-[0.625rem] font-bold text-amber-950">Ảnh chính</span>
              ) : (
                !disabled && (
                  <button
                    type="button"
                    onClick={() => makePrimary(img.id)}
                    className="absolute left-1.5 top-1.5 rounded-full bg-black/65 px-2 py-0.5 text-[0.625rem] font-semibold text-stone-100 opacity-0 transition group-hover:opacity-100 focus:opacity-100"
                  >
                    Đặt làm ảnh chính
                  </button>
                )
              )}
              {!disabled && (
                <button
                  type="button"
                  onClick={() => remove(img.id)}
                  aria-label={`Xoá ảnh ${index + 1}`}
                  className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-black/65 text-stone-100 hover:bg-red-500"
                >
                  <Icon name="close" className="text-sm!" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <p className={`mt-2 text-xs ${error ? 'text-red-400' : 'text-stone-500'}`}>
        {error ?? `Đã chọn ${images.length}/${IMAGE_MAX} ảnh.`}
      </p>
      {rejected.length > 0 && (
        <ul className="mt-1 text-xs text-red-300">
          {rejected.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
