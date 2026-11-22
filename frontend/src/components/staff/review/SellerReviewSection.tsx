import type { ReviewSeller } from '../../../types/reviewTask'
import { formatCount } from '../../../utils/format'
import { reviewCard, reviewCardTitle, reviewTile } from './reviewStyles'

function Stat({ label, value, note, accent = false }: { label: string; value: string; note?: string; accent?: boolean }) {
  return (
    <div className={`min-w-0 px-4 py-3 ${reviewTile}`}>
      <dt className="text-[0.6875rem] text-luna-muted">{label}</dt>
      <dd className={`mt-1 break-words text-sm font-bold ${accent ? 'text-luna-primary' : 'text-luna-text'}`}>{value}</dd>
      {note && <dd className="mt-0.5 text-[0.6875rem] text-luna-muted">{note}</dd>}
    </div>
  )
}

/**
 * Thông tin người bán cho REVIEW. Điểm uy tín (khởi điểm 100, BR-REP-01) là cơ chế riêng,
 * không quy đổi từ đánh giá sao. `compact` dùng khi phiên đã khoá (gói gọn một dòng).
 */
export function SellerReviewSection({ seller, compact = false }: { seller: ReviewSeller | null; compact?: boolean }) {
  const reputation = seller?.reputation_score != null ? `${formatCount(seller.reputation_score)}/100` : 'Chưa có'

  if (compact) {
    return (
      <section aria-label="Người bán" className={reviewCard}>
        <h2 className={reviewCardTitle}>Người bán</h2>
        <p className="mt-2 text-xs text-luna-muted">
          {seller
            ? `${seller.name ?? 'Không rõ'} · Uy tín ${reputation} · ${formatCount(seller.approved_products)} sản phẩm đã duyệt`
            : 'Không có thông tin người bán.'}
        </p>
      </section>
    )
  }

  return (
    <section aria-label="Người bán" className={reviewCard}>
      <h2 className={reviewCardTitle}>Người bán</h2>
      {seller ? (
        <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat label="Tên người bán" value={seller.name ?? 'Không rõ'} />
          <Stat label="Điểm uy tín" value={reputation} accent={seller.reputation_score != null} />
          <Stat label="Sản phẩm đã duyệt" value={`${formatCount(seller.approved_products)} sản phẩm`} />
        </dl>
      ) : (
        <p className="mt-3 text-sm text-luna-muted">Không có thông tin người bán cho hồ sơ này.</p>
      )}
    </section>
  )
}
