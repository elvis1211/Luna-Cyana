import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../components/common/Icon'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { ConsignmentRequestDialog } from '../components/seller-product/ConsignmentRequestDialog'
import { ProductStatusChips } from '../components/seller-product/ProductStatusChips'
import { ReviewGallery } from '../components/staff/ReviewGallery'
import { chipCyan, reviewCard, reviewCardTitle, reviewTile } from '../components/staff/reviewStyles'
import { SubmissionHistory } from '../components/staff/SubmissionHistory'
import { VersionDiffSection } from '../components/staff/VersionDiffSection'
import { ApiError, getErrorMessage } from '../services/apiError'
import { consignmentService } from '../services/consignmentService'
import { sellerProductService } from '../services/sellerProductService'
import type { ConsignmentSummary } from '../types/consignment'
import type { SellerProductDetail } from '../types/sellerProduct'
import { formatCount, formatDong, formatViDateTime } from '../utils/format'
import { INVENTORY_LABEL } from '../utils/reviewCriteria'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <dt className="shrink-0 text-xs text-stone-500">{label}</dt>
      <dd className="min-w-0 break-words text-right text-xs font-semibold text-stone-100">{children}</dd>
    </div>
  )
}

function Banner({ tone, title, children, action }: { tone: 'error' | 'info'; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex flex-col gap-3 rounded-xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
        tone === 'error' ? 'border-red-400/50 bg-red-900' : 'border-amber-300/25 bg-amber-300/[0.06]'
      }`}
    >
      <div className="min-w-0">
        <p className={`text-sm font-bold ${tone === 'error' ? 'text-red-400' : 'text-amber-200'}`}>{title}</p>
        {children && <p className={`mt-1 break-words text-sm ${tone === 'error' ? 'text-red-300' : 'text-stone-300'}`}>{children}</p>}
      </div>
      {action}
    </div>
  )
}

export function SellerProductDetailPage() {
  const { productId = '' } = useParams()
  return <ProductDetail key={productId} productId={productId} />
}

function ProductDetail({ productId }: { productId: string }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [detail, setDetail] = useState<SellerProductDetail | null>(null)
  const [error, setError] = useState<{ status: number; message: string } | null>(null)
  const [notice] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? null)

  useEffect(() => {
    if ((location.state as { notice?: string } | null)?.notice) navigate(location.pathname, { replace: true, state: null })
  }, [location, navigate])

  useEffect(() => {
    let active = true
    sellerProductService
      .getMyProduct(productId)
      .then((data) => active && setDetail(data))
      .catch((cause) => active && setError({ status: cause instanceof ApiError ? cause.status : 0, message: getErrorMessage(cause) }))
    return () => {
      active = false
    }
  }, [productId])

  const backTo = `/seller/inventory${detail?.inventory_type === 'CONSIGNMENT' ? '?kho=CONSIGNMENT' : ''}`
  const editTo = `/seller/inventory/${encodeURIComponent(productId)}/edit`

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 py-10 sm:px-8 lg:px-16">
        <Link to={backTo} className="inline-flex items-center gap-1.5 self-start text-xs font-medium text-stone-400 transition hover:text-amber-300">
          <Icon name="arrow_back" className="text-sm!" /> Kho của tôi
        </Link>

        {error ? (
          <div role="alert" className={reviewCard}>
            <h1 className="bm-ui-title text-2xl text-stone-100">{error.status === 404 ? 'Không tìm thấy sản phẩm' : 'Không tải được sản phẩm'}</h1>
            <p className="mt-2 text-sm text-stone-400">{error.message}</p>
          </div>
        ) : !detail ? (
          <p className="text-sm text-stone-400">Đang tải sản phẩm…</p>
        ) : (
          <DetailView detail={detail} notice={notice} editTo={editTo} />
        )}
      </main>
      <Footer />
    </div>
  )
}

function DetailView({ detail, notice, editTo }: { detail: SellerProductDetail; notice: string | null; editTo: string }) {
  const { product, revision } = detail
  const navigate = useNavigate()
  const [consignOpen, setConsignOpen] = useState(false)
  const [consignment, setConsignment] = useState<ConsignmentSummary | null | undefined>(undefined)
  const consignable = detail.inventory_type === 'CONSIGNMENT' && detail.status === 'APPROVED'

  useEffect(() => {
    if (!consignable) return
    let active = true
    consignmentService
      .listConsignments()
      .then((res) => active && setConsignment(res.data.find((c) => c.product_id === detail.product_id && c.status !== 'WITHDRAWN') ?? null))
      .catch(() => active && setConsignment(null))
    return () => {
      active = false
    }
  }, [consignable, detail.product_id])
  const pending = detail.status === 'PENDING_REVIEW'
  const revisionPending = revision?.status === 'PENDING_REVIEW'
  const editable = !pending && !revisionPending && !detail.locked_reason
  const editLabel = detail.status === 'REJECTED' ? 'Sửa và gửi lại' : revision?.status === 'REJECTED' ? 'Sửa bản chỉnh sửa' : 'Chỉnh sửa'

  return (
    <>
      {notice && (
        <div role="status" className="rounded-xl border border-amber-300/30 bg-amber-300/[0.07] px-4 py-3 text-sm text-amber-200">
          {notice}
        </div>
      )}

      <header className="flex flex-col gap-4 border-b border-white/5 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="bm-ui-title break-words text-2xl text-stone-50 sm:text-[1.75rem]">{product.name}</h1>
            <span className={chipCyan}>{INVENTORY_LABEL[detail.inventory_type]}</span>
          </div>
          <ProductStatusChips status={detail.status} submissionNo={detail.submission_no} revisionStatus={revision?.status ?? null} locked={detail.locked_reason != null} />
        </div>
        {editable && (
          <Link to={editTo} className="nx-gold inline-flex min-h-10 shrink-0 items-center gap-2 self-start px-5 lg:self-auto">
            <Icon name="edit" className="text-lg!" /> {editLabel}
          </Link>
        )}
      </header>

      {detail.status === 'REJECTED' && (
        <Banner tone="error" title="Hồ sơ không đạt yêu cầu" action={<Link to={editTo} className="shrink-0 text-xs font-bold text-stone-50 underline-offset-4 hover:underline">Sửa và gửi lại →</Link>}>
          {detail.reject_reason}
        </Banner>
      )}
      {pending && (
        <Banner tone="info" title="Đang chờ bộ phận kiểm duyệt">
          Gửi lúc {formatViDateTime(detail.submitted_at)}. Sản phẩm chưa hiển thị công khai và chưa thể chỉnh sửa cho tới khi có kết quả.
        </Banner>
      )}
      {consignable && consignment === null && (
        <Banner
          tone="info"
          title="Đã vào Kho Ký Gửi"
          action={
            <button type="button" onClick={() => setConsignOpen(true)} className="nx-gold inline-flex min-h-9 shrink-0 items-center px-4 text-xs!">
              Đăng ký dịch vụ ký gửi
            </button>
          }
        >
          Sản phẩm chưa được đưa ra đấu giá. Đăng ký dịch vụ ký gửi Online hoặc Premium để bộ phận đấu giá định giá và lập phiên.
        </Banner>
      )}
      {consignable && consignment && (
        <Banner
          tone="info"
          title="Đang trong quy trình ký gửi"
          action={
            <Link to={`/seller/consignments/${encodeURIComponent(consignment.consignment_id)}`} className="shrink-0 text-xs font-bold text-stone-50 underline-offset-4 hover:underline">
              Xem yêu cầu ký gửi →
            </Link>
          }
        />
      )}
      {consignOpen && (
        <ConsignmentRequestDialog
          productId={detail.product_id}
          productName={product.name}
          onCancel={() => setConsignOpen(false)}
          onCreated={(created) =>
            navigate(`/seller/consignments/${encodeURIComponent(created.consignment_id)}`, {
              state: { notice: 'Đã gửi yêu cầu ký gửi. Bộ phận đấu giá sẽ thẩm định và gửi đề xuất giá, phí.' },
            })
          }
        />
      )}
      {detail.locked_reason && <Banner tone="info" title="Đang khoá chỉnh sửa">{detail.locked_reason}</Banner>}
      {revision?.status === 'REJECTED' && (
        <Banner tone="error" title="Bản chỉnh sửa không đạt — bản đang bán vẫn giữ nguyên" action={editable ? <Link to={editTo} className="shrink-0 text-xs font-bold text-stone-50 underline-offset-4 hover:underline">Sửa bản chỉnh sửa →</Link> : undefined}>
          {revision.reject_reason}
        </Banner>
      )}
      {revisionPending && (
        <Banner tone="info" title="Bản chỉnh sửa đang chờ duyệt">
          Gửi lúc {formatViDateTime(revision.submitted_at)}. Người mua vẫn thấy bản đang bán cho tới khi bản sửa được phê duyệt.
        </Banner>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <ReviewGallery images={product.image_urls} title={product.name} />
          {revision && <VersionDiffSection current={product} next={revision.payload} changed={revision.changed_fields} />}
          {detail.history.length > 0 && <SubmissionHistory history={detail.history} showReviewer={false} />}
        </div>

        <section aria-labelledby="info-title" className={`self-start ${reviewCard}`}>
          <h2 id="info-title" className={`border-b border-white/5 pb-4 ${reviewCardTitle}`}>
            {detail.status === 'APPROVED' ? 'Bản đang áp dụng' : 'Nội dung đã gửi'}
          </h2>
          <dl className="mt-3">
            <Row label="Danh mục">{product.category}</Row>
            <Row label="Thương hiệu">{product.brand ?? <span className="font-normal text-stone-500">Không khai báo</span>}</Row>
            <Row label="Serial">{product.serial ?? <span className="font-normal text-stone-500">Không có</span>}</Row>
            <Row label="Số lượng">{formatCount(product.quantity)}</Row>
            <Row label="Tình trạng">{product.condition ?? <span className="font-normal text-stone-500">Không cung cấp</span>}</Row>
            {product.price != null && <Row label="Giá bán">{formatDong(product.price)}</Row>}
            <Row label="Cập nhật">{formatViDateTime(detail.updated_at)}</Row>
          </dl>
          <h3 className="mt-4 text-xs text-stone-500">Mô tả</h3>
          <p className={`mt-2 whitespace-pre-line break-words p-3.5 text-xs leading-5 text-stone-300 ${reviewTile}`}>{product.description}</p>
        </section>
      </div>
    </>
  )
}
