import { Link } from 'react-router-dom'
import { Icon } from '../../common/Icon'
import { Photo } from './ReviewGallery'
import type { ReviewRequestDetail } from '../../../types/reviewTask'
import { INVENTORY_LABEL } from '../../../utils/reviewCriteria'

/** Màn "Phê duyệt thành công": sản phẩm đã vào kho Seller tương ứng (hoặc bản sửa đã được áp dụng). */
export function ApproveSuccess({ request, queueTarget }: { request: ReviewRequestDetail; queueTarget: string }) {
  const cover = request.product.image_urls[0]
  const message =
    request.type === 'EDIT'
      ? 'Bản chỉnh sửa đã được áp dụng cho sản phẩm.'
      : `Sản phẩm đã được xác nhận vào ${INVENTORY_LABEL[request.inventory_type]} của người bán.`
  return (
    <section
      role="status"
      className="mx-auto mt-6 w-full max-w-xl rounded-2xl border border-luna-primary/25 bg-luna-surface px-6 py-10 text-center shadow-[0_0_40px_rgb(116_220_229/0.08)] sm:px-10"
    >
      <span className="mx-auto grid size-16 place-items-center rounded-full border-2 border-luna-primary text-luna-primary shadow-[0_0_20px_2px_rgb(116_220_229/0.25)]">
        <Icon name="check" className="text-3xl! font-bold" />
      </span>
      <h1 className="bm-ui-title mt-5 text-2xl text-luna-text">Phê duyệt thành công</h1>
      <p className="mt-1.5 text-sm text-luna-muted">{message}</p>

      <div className="mt-7 flex items-center gap-4 rounded-lg border border-white/5 bg-luna-bg p-3 text-left">
        {cover ? (
          <Photo url={cover} alt="" className="size-14 shrink-0 rounded-lg object-cover" />
        ) : (
          <span className="size-14 shrink-0 rounded-lg bg-linear-to-br from-luna-primary to-luna-danger" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[0.6875rem] text-luna-muted">Lần gửi {request.submission_no}</p>
          <p className="truncate text-sm font-bold text-luna-text">{request.product.name}</p>
          <p className="truncate text-xs font-semibold text-luna-primary">{INVENTORY_LABEL[request.inventory_type]}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[0.6875rem] text-luna-muted">Người bán</p>
          <p className="text-xs font-bold text-luna-text">{request.seller?.name ?? request.seller_name ?? 'Không rõ'}</p>
        </div>
      </div>

      <Link to={queueTarget} className="nx-gold mt-8 inline-flex min-h-11 items-center justify-center px-8">
        Về hàng đợi chung
      </Link>
    </section>
  )
}
