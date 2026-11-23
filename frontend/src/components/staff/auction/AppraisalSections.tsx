import { useState } from 'react'
import type { ReactNode } from 'react'
import { Icon } from '../../common/Icon'
import { Photo } from '../review/ReviewGallery'
import type { ConsignmentAppraisal, OwnerTier } from '../../../types/staffAuction'
import { formatDong } from '../../../utils/format'
import { auctionCard } from './auctionOpsStyles'

const TIER_LABEL: Record<OwnerTier, string> = {
  VIP_DIAMOND: 'VIP Diamond',
  VIP_GOLD: 'VIP Gold',
  TRUSTED: 'Thân thiết',
  COLLECTOR: 'Nhà sưu tầm',
}

const decimal1 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })
const shortMoney = (n: number) => (n >= 1e9 ? `${decimal1.format(n / 1e9)} tỷ` : `${decimal1.format(n / 1e6)} tr`)

const sectionTitle = 'flex items-center gap-3 text-xl font-bold text-luna-text'

/** Ảnh hiện vật: ảnh lớn + cột ảnh chi tiết, bấm ảnh nhỏ để xem lớn */
export function AppraisalGallery({ appraisal }: { appraisal: ConsignmentAppraisal }) {
  const [index, setIndex] = useState(0)
  const images = appraisal.images
  const current = images[index] ?? images[0]
  return (
    <section aria-labelledby="appraisal-photos" className={`${auctionCard} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="appraisal-photos" className={sectionTitle}>
          <Icon name="photo_library" className="text-2xl text-luna-primary" />
          Tài liệu hình ảnh hiện vật ({images.length} ảnh)
        </h2>
        <span className="text-xs text-luna-muted">Bấm ảnh nhỏ để xem lớn</span>
      </div>
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
        <figure className="relative overflow-hidden rounded-xl bg-luna-bg">
          {current && <Photo key={current.url} url={current.url} alt={`${appraisal.title} — ${current.caption}`} className="aspect-[4/3] w-full object-cover sm:aspect-auto sm:h-[420px]" />}
          <figcaption className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-lg bg-luna-bg/85 px-3 py-1.5 text-sm font-semibold text-luna-text">{current?.caption}</span>
            {appraisal.dimensions && (
              <span className="rounded-lg bg-luna-bg/85 px-3 py-1.5 text-sm tabular-nums text-luna-primary">{appraisal.dimensions}</span>
            )}
          </figcaption>
        </figure>
        {images.length > 1 && (
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-1 sm:content-start">
            {images.map((image, i) =>
              i === index ? null : (
                <li key={image.url}>
                  <button
                    type="button"
                    onClick={() => setIndex(i)}
                    className="group relative block w-full overflow-hidden rounded-xl bg-luna-bg ring-luna-primary/60 transition hover:ring-2"
                  >
                    <Photo url={image.url} alt={image.caption} className="aspect-square w-full object-cover sm:aspect-auto sm:h-[130px]" />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-luna-bg to-transparent px-2 pb-1.5 pt-5 text-left text-xs font-semibold text-luna-text">
                      {image.caption}
                    </span>
                  </button>
                </li>
              ),
            )}
          </ul>
        )}
      </div>
    </section>
  )
}

/** Hồ sơ thẩm định & nguồn gốc */
export function ProvenanceSection({ appraisal }: { appraisal: ConsignmentAppraisal }) {
  const facts: { label: string; value: ReactNode }[] = [
    { label: 'Danh mục', value: appraisal.category },
    { label: 'Xuất xứ', value: appraisal.origin },
    { label: 'Niên đại ước định', value: appraisal.era },
    {
      label: 'Chứng chỉ giám định',
      value: appraisal.certificate ? (
        appraisal.certificate.url ? (
          <a href={appraisal.certificate.url} target="_blank" rel="noreferrer" className="inline-flex items-start gap-1 text-luna-primary hover:text-luna-primary-soft">
            {appraisal.certificate.issuer} <Icon name="open_in_new" className="text-base" />
          </a>
        ) : (
          <span className="text-luna-primary">{appraisal.certificate.issuer}</span>
        )
      ) : (
        <span className="text-luna-muted">Chưa có</span>
      ),
    },
  ]
  return (
    <section aria-labelledby="appraisal-provenance" className={`${auctionCard} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="appraisal-provenance" className={sectionTitle}>
          <Icon name="verified" className="text-2xl text-luna-primary" />
          Hồ sơ thẩm định & Nguồn gốc
        </h2>
        {appraisal.verified_registry ? (
          <span className="rounded-full border border-luna-primary/40 bg-luna-primary/10 px-3 py-1 text-xs font-semibold text-luna-primary">Đã đối soát CSDL quốc gia</span>
        ) : (
          <span className="rounded-full border border-luna-line px-3 py-1 text-xs font-semibold text-luna-muted">Chưa đối soát CSDL</span>
        )}
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {facts.map((f) => (
          <div key={f.label} className="rounded-xl bg-luna-bg/70 p-3">
            <dt className="text-xs text-luna-muted">{f.label}</dt>
            <dd className="mt-1 text-sm font-semibold leading-6 text-luna-text">{f.value}</dd>
          </div>
        ))}
      </dl>
      {appraisal.analysis && (
        <div className="mt-4 rounded-xl bg-luna-bg/70 p-4">
          <p className="text-xs font-semibold text-luna-muted">{appraisal.analysis.title}</p>
          <p className="mt-2 text-sm leading-7 text-luna-text">{appraisal.analysis.summary}</p>
        </div>
      )}
    </section>
  )
}

/** Thông tin chủ hàng và kỳ vọng giá của họ */
export function OwnerSection({ appraisal }: { appraisal: ConsignmentAppraisal }) {
  const { owner } = appraisal
  const initials = owner.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
  return (
    <section aria-label="Chủ hàng ký gửi" className={`${auctionCard} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-full border border-luna-danger/40 bg-luna-danger-fill font-bold text-luna-danger">{initials}</span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2">
              <span className="text-lg font-bold text-luna-text">{owner.name}</span>
              {owner.tier && (
                <span className="rounded-full border border-luna-danger/40 bg-luna-danger-fill px-2 py-0.5 text-[0.6875rem] font-bold uppercase text-luna-danger">
                  {TIER_LABEL[owner.tier]}
                </span>
              )}
            </p>
          </div>
        </div>
        <p className="text-right text-sm text-luna-muted">
          <b className="block text-base text-luna-primary">{owner.items_sold} hiện vật</b>
          đã giao dịch thành công
        </p>
      </div>
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-luna-bg/70 p-4">
          <p className="text-xs text-luna-muted">Kỳ vọng của chủ hàng</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-luna-text">{formatDong(appraisal.seller_target)}</p>
          <p className="mt-1 text-xs text-luna-muted">Mong muốn chốt giá gõ búa tối đa</p>
        </div>
        <div className="rounded-xl bg-luna-bg/70 p-4">
          <p className="text-xs text-luna-muted">Giá bảo lưu tối thiểu cam kết</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-luna-danger">{formatDong(appraisal.seller_reserve)}</p>
          <p className="mt-1 text-xs text-luna-muted">Không bán nếu dưới ngưỡng này</p>
        </div>
      </div>
    </section>
  )
}

/** Tham chiếu giá gõ búa các lô cùng dòng theo quý */
export function PriceHistoryCard({ appraisal }: { appraisal: ConsignmentAppraisal }) {
  const rows = appraisal.price_history
  const max = Math.max(...rows.map((r) => r.value), 1)
  const actual = rows.filter((r) => !r.forecast)
  const first = actual[0]?.value
  const last = actual[actual.length - 1]?.value
  const growth = first && last ? (last - first) / first : null
  return (
    <section aria-labelledby="price-history" className={`${auctionCard} p-5`}>
      <div className="flex items-start justify-between gap-3">
        <h2 id="price-history" className="text-xs font-bold uppercase tracking-[0.12em] text-luna-body">
          Tham chiếu giá gõ búa ({appraisal.price_history_label})
        </h2>
        {growth != null && (
          <span className={`shrink-0 text-sm font-bold ${growth >= 0 ? 'text-luna-primary' : 'text-luna-danger'}`}>
            {growth >= 0 ? '+' : '−'}
            {decimal1.format(Math.abs(growth) * 100)}%
          </span>
        )}
      </div>
      {rows.length === 0 && (
        <p className="mt-4 text-sm leading-6 text-luna-muted">Chưa có phiên nào cùng danh mục chốt giá để tham chiếu. Định giá theo kỳ vọng của chủ hàng và hồ sơ hiện vật.</p>
      )}
      <ul className="mt-5 grid grid-cols-4 items-end gap-3">
        {rows.map((r) => (
          <li key={r.label} className="flex flex-col items-center gap-2" title={`${r.label}: ${formatDong(r.value)}`}>
            <span className={`text-[0.6875rem] tabular-nums ${r.forecast ? 'font-semibold text-luna-primary' : 'text-luna-muted'}`}>{shortMoney(r.value)}</span>
            <span className="flex h-24 w-full items-end">
              <span
                className={`w-full rounded-t-md ${r.forecast ? 'bg-luna-primary shadow-[0_0_14px_rgb(116_220_229/0.45)]' : 'bg-luna-elevated'}`}
                style={{ height: `${Math.max(8, Math.round((r.value / max) * 100))}%` }}
              />
            </span>
            <span className={`text-center text-[0.6875rem] ${r.forecast ? 'font-semibold text-luna-primary' : 'text-luna-muted'}`}>{r.label}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
