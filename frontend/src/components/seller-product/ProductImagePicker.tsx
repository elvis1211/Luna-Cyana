import { useRef, useState } from 'react'
import { IMAGE_MAX, IMAGE_MIN } from '../../utils/reviewCriteria'
import { IMAGE_ACCEPT, IMAGE_MAX_MB, imageFileProblem } from '../../utils/productRules'
import { Icon } from '../common/Icon'
import { fromFile, releaseImage } from '../../utils/pickedImage'
import type { PickedImage } from '../../utils/pickedImage'

/** Chọn 3–10 ảnh JPEG/PNG/WebP, tối đa 2MB mỗi ảnh (BR-INV-03). Ảnh đầu tiên là ảnh chính. */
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
  /** Mã băm nội dung theo id ảnh, để phát hiện ảnh trùng (đổi tên file vẫn trùng) */
  const hashes = useRef(new Map<string, string>())
  const [rejected, setRejected] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)
  const full = images.length >= IMAGE_MAX

  /** Mã băm của ảnh đang có (file mới chọn hoặc ảnh đã tải lên máy chủ); null nếu không đọc được */
  async function hashOf(img: PickedImage): Promise<string | null> {
    const cached = hashes.current.get(img.id)
    if (cached) return cached
    try {
      const buf = img.file ? await img.file.arrayBuffer() : img.remoteUrl ? await (await fetch(img.remoteUrl, { credentials: 'include' })).arrayBuffer() : null
      if (!buf) return null
      const h = await sha256(buf)
      hashes.current.set(img.id, h)
      return h
    } catch {
      return null
    }
  }

  // Một sản phẩm không được có hai ảnh giống hệt (backend cũng chặn); báo ngay khi chọn
  async function add(files: File[]) {
    const problems: string[] = []
    const accepted: PickedImage[] = []
    const seen = new Set((await Promise.all(images.map(hashOf))).filter((h): h is string => !!h))
    for (const file of files) {
      const problem = imageFileProblem(file)
      if (problem) { problems.push(problem); continue }
      if (images.length + accepted.length >= IMAGE_MAX) { problems.push(`${file.name}: đã đủ ${IMAGE_MAX} ảnh.`); continue }
      const picked = fromFile(file)
      const h = await hashOf(picked)
      if (h && seen.has(h)) {
        releaseImage(picked)
        problems.push(`${file.name}: trùng với một ảnh đã có của sản phẩm. Mỗi ảnh chỉ được đăng một lần.`)
        continue
      }
      if (h) seen.add(h)
      accepted.push(picked)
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
          if (!disabled && !full) void add(Array.from(e.dataTransfer.files))
        }}
        className={`flex flex-col items-center gap-2 rounded-luna-sm border-2 border-dashed px-4 py-8 text-center transition ${
          dragging ? 'border-luna-primary bg-luna-primary/5' : error ? 'border-luna-danger/70' : 'border-luna-line bg-luna-surface/50'
        }`}
      >
        <span className="grid size-12 place-items-center rounded-full bg-luna-primary/10 text-luna-primary"><Icon name="cloud_upload" className="text-2xl" /></span>
        <p className="text-sm text-luna-body">
          Kéo thả ảnh vào đây hoặc{' '}
          <button
            type="button"
            disabled={disabled || full}
            onClick={() => inputRef.current?.click()}
            className="font-semibold text-luna-primary underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:text-luna-body"
          >
            chọn ảnh từ máy
          </button>
        </p>
        <p className="text-xs text-luna-muted">
          {IMAGE_MIN}–{IMAGE_MAX} ảnh · JPEG, PNG, WebP · tối đa {IMAGE_MAX_MB}MB/ảnh · ảnh đầu tiên là ảnh bìa
        </p>
        <input
          ref={inputRef}
          type="file"
          accept={IMAGE_ACCEPT}
          multiple
          hidden
          onChange={(e) => {
            void add(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
      </div>

      {images.length > 0 && (
        <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
          {images.map((img, index) => (
            <li key={img.id} className={`group relative aspect-square overflow-hidden rounded-luna-sm border bg-luna-surface ${index === 0 ? 'border-luna-primary/60' : 'border-luna-line'}`}>
              {img.previewUrl ? (
                <img src={img.previewUrl} alt={`Ảnh ${index + 1}`} className="size-full object-cover" />
              ) : (
                <span className="grid size-full place-items-center p-2 text-center text-[0.625rem] text-luna-body">
                  {img.file?.name ?? 'Ảnh'}
                </span>
              )}
              {index === 0 ? (
                <span className="absolute left-1.5 top-1.5 flex items-center gap-0.5 rounded-full bg-luna-primary px-2 py-0.5 text-[0.625rem] font-bold text-luna-on-primary"><Icon name="star" className="text-xs" />Ảnh bìa</span>
              ) : (
                !disabled && (
                  <button
                    type="button"
                    onClick={() => makePrimary(img.id)}
                    className="absolute left-1.5 top-1.5 rounded-full bg-luna-bg/80 px-2 py-0.5 text-[0.625rem] font-semibold text-luna-text opacity-0 transition group-hover:opacity-100 focus:opacity-100"
                  >
                    Đặt làm ảnh bìa
                  </button>
                )
              )}
              {!disabled && (
                <button
                  type="button"
                  onClick={() => remove(img.id)}
                  aria-label={`Xoá ảnh ${index + 1}`}
                  className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-luna-bg/80 text-luna-text hover:bg-luna-danger hover:text-luna-on-primary"
                >
                  <Icon name="close" className="text-sm!" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <p className={`mt-3 text-xs ${error ? 'text-luna-danger' : 'text-luna-body'}`}>
        {error ?? `Đã chọn ${images.length}/${IMAGE_MAX} ảnh.`}
      </p>
      {rejected.length > 0 && (
        <ul className="mt-1 text-xs text-luna-danger">
          {rejected.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

async function sha256(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buf)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}
