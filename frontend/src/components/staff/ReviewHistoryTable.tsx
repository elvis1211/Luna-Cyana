import { Link } from 'react-router-dom'
import type { ReviewHistoryItem } from '../../types/reviewTask'
import { FIELD_LABEL, REQUEST_TYPE_LABEL } from '../../utils/reviewCriteria'
import { staffReviewDetailPath } from '../../utils/staffPaths'
import { Icon } from '../common/Icon'
import { Photo } from './ReviewGallery'

const time = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false })
const day = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' })

/** "Thêm mới" hoặc "Sửa mô tả, hình ảnh" */
function typeLabel(item: ReviewHistoryItem) {
  if (item.type === 'CREATE' || item.changed_fields.length === 0) return REQUEST_TYPE_LABEL[item.type]
  const fields = item.changed_fields.map((f) => FIELD_LABEL[f].toLowerCase())
  return `Sửa ${fields.slice(0, 2).join(', ')}${fields.length > 2 ? '…' : ''}`
}

/** Bảng hồ sơ staff đã quyết định: sản phẩm, loại hồ sơ, người gửi, kết quả, giờ hoàn tất, xem lại biên bản. */
export function ReviewHistoryTable({ rows, showDate = false }: { rows: ReviewHistoryItem[]; showDate?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-white/5 bg-[#061b2a]">
      <table className="w-full min-w-[880px] text-left">
        <thead>
          <tr className="border-b border-white/5 text-[0.6875rem] font-bold uppercase tracking-wider text-stone-400">
            <th scope="col" className="px-5 py-4">Sản phẩm</th>
            <th scope="col" className="px-4 py-4">Loại hồ sơ</th>
            <th scope="col" className="px-4 py-4">Người gửi</th>
            <th scope="col" className="px-4 py-4">Kết quả thẩm định</th>
            <th scope="col" className="whitespace-nowrap px-4 py-4 text-center">Hoàn tất</th>
            <th scope="col" className="px-5 py-4 text-center">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.request_id} className="border-b border-white/5 last:border-b-0">
              <td className="px-5 py-4">
                <div className="flex items-center gap-3">
                  {row.cover_url ? (
                    <Photo url={row.cover_url} alt="" className="size-12 shrink-0 rounded-md object-cover" />
                  ) : (
                    <span className="size-12 shrink-0 rounded-md bg-[#0a2537]" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-stone-50">{row.product_name}</p>
                    {row.product_subtitle && <p className="truncate text-xs text-stone-400">{row.product_subtitle}</p>}
                  </div>
                </div>
              </td>
              <td className="px-4 py-4">
                <span className="inline-block rounded-md bg-[#0a2537] px-2.5 py-1 text-xs text-stone-200">{typeLabel(row)}</span>
              </td>
              <td className="px-4 py-4">
                <p className="text-sm text-stone-100">{row.seller_name ?? 'Không rõ'}</p>
              </td>
              <td className="px-4 py-4">
                {row.result === 'APPROVED' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 font-mono text-[0.6875rem] font-bold text-emerald-400">
                    <span className="size-1.5 rounded-full bg-emerald-400" /> PHÊ DUYỆT
                  </span>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-red-400/40 bg-red-900 px-2.5 py-0.5 font-mono text-[0.6875rem] font-bold text-red-400">
                      <span className="size-1.5 rounded-full bg-red-400" /> KHÔNG ĐẠT
                    </span>
                    {row.reject_reason && <p className="mt-1 max-w-[14rem] text-xs leading-4 text-red-300">{row.reject_reason}</p>}
                  </>
                )}
              </td>
              <td className="px-4 py-4 text-center text-sm tabular-nums text-stone-100">
                {time.format(new Date(row.decided_at))}
                {showDate && <span className="block text-[0.6875rem] text-stone-500">{day.format(new Date(row.decided_at))}</span>}
              </td>
              <td className="px-5 py-4 text-center">
                <Link
                  to={staffReviewDetailPath(row.request_id)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-amber-300 hover:text-amber-200"
                >
                  <Icon name="visibility" className="text-base!" /> Xem lại biên bản
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
