import type { ProductField, ProductSnapshot } from '../../../types/reviewTask'
import { formatCount, formatDong } from '../../../utils/format'
import { FIELD_LABEL } from '../../../utils/reviewCriteria'
import { Photo } from './ReviewGallery'
import { reviewCard, reviewCardTitle, reviewTile } from './reviewStyles'

function valueText(field: ProductField, snapshot: ProductSnapshot): string {
  const value = snapshot[field]
  if (value == null || value === '') return 'Không khai báo'
  if (field === 'price') return formatDong(value as number)
  if (field === 'quantity') return formatCount(value as number)
  if (field === 'image_urls') return `${(value as string[]).length} ảnh`
  return String(value)
}

/** Yêu cầu EDIT: so sánh bản Seller gửi với bản đang áp dụng (§7.3). */
export function VersionDiffSection({
  current,
  next,
  changed,
}: {
  current: ProductSnapshot
  next: ProductSnapshot
  changed: ProductField[]
}) {
  return (
    <section aria-labelledby="diff-title" className={reviewCard}>
      <h2 id="diff-title" className={reviewCardTitle}>Thay đổi so với bản đang áp dụng</h2>
      <p className="mt-1 text-xs leading-5 text-luna-muted">
        Bản đang áp dụng vẫn hiệu lực với người mua cho tới khi bản chỉnh sửa được phê duyệt.
      </p>
      {changed.length > 0 && changed.every((field) => field.startsWith('shipping_')) &&
        [current.shipping_weight_grams,current.shipping_length_cm,current.shipping_width_cm,current.shipping_height_cm].some((value) => value == null) &&
        <p className="mt-3 text-sm text-luna-primary">Bổ sung số đo đóng gói còn thiếu. Giữ nguyên sản phẩm, giá, số lượng, phiên đấu giá và các khoản tiền đã chốt.</p>}
      {changed.length === 0 ? (
        <p className="mt-4 text-sm text-luna-muted">Không có trường nào thay đổi.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {changed.map((field) => (
            <li key={field} className={`p-3.5 ${reviewTile}`}>
              <p className="text-xs font-bold text-luna-text">{FIELD_LABEL[field]}</p>
              {field === 'image_urls' ? (
                <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[
                    { label: 'Đang áp dụng', urls: current.image_urls, tone: 'text-luna-muted' },
                    { label: 'Bản gửi duyệt', urls: next.image_urls, tone: 'text-luna-primary' },
                  ].map((side) => (
                    <div key={side.label}>
                      <p className={`text-[0.6875rem] ${side.tone}`}>{side.label} · {side.urls.length} ảnh</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {side.urls.map((url, i) => (
                          <Photo key={`${url}-${i}`} url={url} alt="" className="block size-10 rounded-md object-cover" />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <dl className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-[0.6875rem] text-luna-muted">Đang áp dụng</dt>
                    <dd className="mt-0.5 break-words text-luna-muted line-through decoration-luna-line">{valueText(field, current)}</dd>
                  </div>
                  <div>
                    <dt className="text-[0.6875rem] text-luna-primary">Bản gửi duyệt</dt>
                    <dd className="mt-0.5 break-words text-luna-text">{valueText(field, next)}</dd>
                  </div>
                </dl>
              )}
              {field === 'price' && <p className="mt-2 text-[0.6875rem] text-luna-muted">Chỉ xem — giá bán không thuộc tiêu chí kiểm duyệt.</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
