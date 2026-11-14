import { Link } from 'react-router-dom'
import { formatAddedDate } from '../../utils/format'
import { Icon } from '../common/Icon'
import type { SellerProfile } from '../../types/auction'

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || '?'

function Stars({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`${value.toFixed(1)} out of 5`} className="inline-flex text-(--nx-secondary)">
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name="star" className={`text-sm! ${value >= n - 0.25 ? '' : 'opacity-25'}`} />
      ))}
    </span>
  )
}

/**
 * Hồ sơ seller: uy tín và độ tin cậy nằm cạnh thông tin lot.
 * Chỉ hiện các số liệu mà BE trả về — không có thì bỏ qua, không bịa.
 */
export function SellerCard({ seller, sellerId }: { seller?: SellerProfile; sellerId?: string }) {
  // Không hiện mã người dùng khi thiếu tên
  const name = seller?.name ?? 'Người bán'
  const stats = [
    seller?.reputation_score !== undefined && { label: 'Điểm uy tín', value: `${seller.reputation_score}/100` },
    seller?.rating !== undefined && { label: 'Đánh giá', value: seller.rating.toFixed(1), stars: seller.rating },
    seller?.completed_sales !== undefined && { label: 'Giao dịch thành công', value: seller.completed_sales.toLocaleString('en-US') },
    seller?.review_count !== undefined && { label: 'Reviews', value: seller.review_count.toLocaleString('en-US') },
  ].filter(Boolean) as { label: string; value: string; stars?: number }[]
  const reviews = seller?.reviews ?? []

  return (
    <section aria-label="Người bán" className="rounded-xl border border-white/10 bg-[#061b2a] p-5">
      <div className="flex items-center gap-4">
        {seller?.avatar_url ? (
          <img src={seller.avatar_url} alt="" className="size-14 shrink-0 rounded-full border border-(--nx-primary)/50 object-cover" />
        ) : (
          <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full border border-(--nx-primary)/50 bg-(--nx-surface-high) font-display text-lg text-(--nx-secondary)">
            {initials(name)}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="nx-title truncate text-lg text-(--nx-text)">
            {sellerId ? (
              <Link to={`/nguoi-ban/${encodeURIComponent(sellerId)}`} className="hover:text-(--nx-secondary) hover:underline">
                {name}
              </Link>
            ) : (
              name
            )}
          </h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-(--nx-text-subtle)">
            {seller?.verified ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                <Icon name="verified" className="text-sm!" /> Verified seller
              </span>
            ) : (
              <span>Người bán chưa xác minh danh tính</span>
            )}
            {seller?.member_since && <span>Member since {formatAddedDate(seller.member_since)}</span>}
          </p>
        </div>
      </div>

      {stats.length > 0 ? (
        <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg bg-white/10 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="bg-[#0a2537] px-3 py-2.5">
              <dt className="text-xs text-(--nx-text-subtle)">{s.label}</dt>
              <dd className="mt-0.5 flex items-center gap-1.5 text-base font-semibold tabular-nums text-(--nx-text)">
                {s.value}
                {s.stars !== undefined && <Stars value={s.stars} />}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-3 text-sm text-(--nx-text-muted)">Người bán chưa có thông tin uy tín.</p>
      )}

      {reviews.length > 0 && (
        <ul aria-label="Đánh giá người bán" className="mt-4 grid gap-3 md:grid-cols-3">
          {reviews.slice(0, 3).map((r, i) => (
            <li key={i} className="flex flex-col gap-1.5 rounded-lg border border-white/10 p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <Stars value={r.rating} />
                <span className="text-xs text-(--nx-text-subtle)">{formatAddedDate(r.date)}</span>
              </div>
              <p className="line-clamp-3 leading-5 text-(--nx-text)">{r.comment}</p>
              <p className="mt-auto text-xs text-(--nx-text-subtle)">{r.reviewer}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
