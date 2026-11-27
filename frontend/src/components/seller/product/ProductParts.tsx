import { useState } from 'react'
import { Pill } from '../../buyer/BuyerUi'
import { relativeDay } from '../../buyer/buyerStyles'
import { Icon } from '../../common/Icon'
import { money } from '../../guest/lunaFormat'
import type { ProductField, ProductSnapshot, SubmissionRound } from '../../../types/reviewTask'

/** Ảnh lớn + dải ảnh nhỏ (ảnh đầu là ảnh bìa) */
export function ProductGallery({ images, title }: { images: string[]; title: string }) {
  const [active, setActive] = useState(0)
  const index = Math.min(active, Math.max(0, images.length - 1))
  if (images.length === 0) {
    return (
      <div className="grid aspect-[4/3] place-items-center rounded-luna border border-luna-line bg-luna-elevated/40 text-luna-body">
        <span className="flex flex-col items-center gap-2 text-sm"><Icon name="image_not_supported" className="text-4xl" />Chưa có ảnh</span>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-luna border border-luna-line bg-luna-surface">
        <img src={images[index]} alt={`${title}: ảnh ${index + 1}`} className="size-full object-contain" />
        <span className="luna-num absolute bottom-3 right-3 rounded-full bg-luna-bg/80 px-2.5 py-1 text-xs text-luna-text">{index + 1} / {images.length}</span>
      </div>
      {images.length > 1 && (
        <ul className="grid grid-cols-5 gap-2 sm:grid-cols-6">
          {images.map((url, i) => (
            <li key={url}>
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-label={`Xem ảnh ${i + 1}`}
                aria-current={i === index}
                className={`block aspect-square w-full overflow-hidden rounded-luna-sm border-2 transition ${i === index ? 'border-luna-primary' : 'border-transparent opacity-70 hover:opacity-100'}`}
              >
                <img src={url} alt="" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const RESULT = {
  PENDING: { label: 'Đang chờ', tone: 'warn', icon: 'hourglass_top' },
  APPROVED: { label: 'Đã duyệt', tone: 'ok', icon: 'check_circle' },
  REJECTED: { label: 'Không đạt', tone: 'alert', icon: 'cancel' },
} as const

/** Các lần gửi thẩm định, mới nhất trước */
export function SubmissionTimeline({ history }: { history: SubmissionRound[] }) {
  const rounds = history.slice().sort((a, b) => b.submission_no - a.submission_no)
  return (
    <section className="rounded-luna border border-luna-line bg-luna-elevated/40 p-5">
      <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-luna-text"><Icon name="history" className="text-xl text-luna-primary" />Lịch sử thẩm định</h2>
      <ol className="relative flex flex-col gap-5 border-l border-luna-line pl-5">
        {rounds.map((r) => {
          const s = RESULT[r.result]
          return (
            <li key={r.submission_no} className="relative">
              <span className={`absolute -left-[27px] top-1 size-3 rounded-full ring-4 ring-luna-elevated ${r.result === 'APPROVED' ? 'bg-luna-success' : r.result === 'REJECTED' ? 'bg-luna-danger' : 'bg-luna-primary-soft'}`} />
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-luna-text">Lần gửi {r.submission_no}</span>
                <Pill tone={s.tone} icon={s.icon}>{s.label}</Pill>
              </div>
              <p className="mt-1 text-xs text-luna-body">
                Gửi {relativeDay(r.submitted_at, true)}
                {r.reviewed_at && <> · Kết quả {relativeDay(r.reviewed_at, true)}</>}
              </p>
              {r.feedback && <p className="mt-2 rounded-luna-sm border border-luna-line bg-luna-surface/50 p-3 text-sm leading-relaxed text-luna-body">{r.feedback}</p>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

const FIELD_LABEL: Record<ProductField, string> = {
  shipping_weight_grams: 'Khối lượng đóng gói (g)',
  shipping_length_cm: 'Chiều dài đóng gói (cm)',
  shipping_width_cm: 'Chiều rộng đóng gói (cm)',
  shipping_height_cm: 'Chiều cao đóng gói (cm)',

  name: 'Tên sản phẩm',
  category: 'Danh mục',
  brand: 'Thương hiệu',
  serial: 'Serial',
  quantity: 'Số lượng',
  condition: 'Tình trạng',
  description: 'Mô tả',
  image_urls: 'Hình ảnh',
  price: 'Giá',
}

function show(field: ProductField, s: ProductSnapshot): string {
  const v = s[field]
  if (field === 'image_urls') return `${(v as string[]).length} ảnh`
  if (field === 'price') return v == null ? '—' : money(v as number)
  return v == null || v === '' ? '—' : String(v)
}

/** So sánh bản đang bán và bản sửa chờ duyệt / bị từ chối */
export function RevisionDiff({ current, next, changed }: { current: ProductSnapshot; next: ProductSnapshot; changed: ProductField[] }) {
  if (!changed.length) return null
  return (
    <section className="rounded-luna border border-luna-line bg-luna-elevated/40 p-5">
      <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-luna-text"><Icon name="difference" className="text-xl text-luna-primary" />Nội dung bản chỉnh sửa</h2>
      <dl className="flex flex-col divide-y divide-luna-line/60 rounded-luna-sm border border-luna-line bg-luna-surface/50 text-sm">
        {changed.map((f) => (
          <div key={f} className="grid gap-2 px-4 py-3 sm:grid-cols-[120px_minmax(0,1fr)_minmax(0,1fr)]">
            <dt className="text-xs font-semibold uppercase tracking-wider text-luna-body">{FIELD_LABEL[f]}</dt>
            <dd className="min-w-0 break-words text-luna-body line-through decoration-luna-danger/60">{show(f, current)}</dd>
            <dd className="min-w-0 break-words font-medium text-luna-primary">{show(f, next)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
