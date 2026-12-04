import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { Banner, PageHeader, Pill } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, relativeDay } from '../../components/buyer/buyerStyles'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { Icon } from '../../components/common/Icon'
import { ProductGallery, RevisionDiff, SubmissionTimeline } from '../../components/seller/product/ProductParts'
import { ConsignmentRequestDialog } from '../../components/seller-product/ConsignmentRequestDialog'
import { ProductStatusChips } from '../../components/seller-product/ProductStatusChips'
import { ApiError, getErrorMessage } from '../../services/apiError'
import { consignmentService } from '../../services/consignmentService'
import { sellerProductService } from '../../services/sellerProductService'
import type { ConsignmentSummary } from '../../types/consignment'
import type { SellerProductDetail } from '../../types/sellerProduct'
import { KHO_LABEL } from '../../components/seller/product/productLabels'

/** Chi tiết một sản phẩm trong kho người bán: trạng thái thẩm định, bản sửa, lịch sử, đăng ký ký gửi. */
export function SellerProductDetailPage() {
  const { productId = '' } = useParams()
  return (
    <SellerLayout title="Chi tiết sản phẩm">
      <ProductDetail key={productId} productId={productId} />
    </SellerLayout>
  )
}

function ProductDetail({ productId }: { productId: string }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [detail, setDetail] = useState<SellerProductDetail | null>(null)
  const [error, setError] = useState<{ status: number; message: string } | null>(null)
  const [notice, setNotice] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? null)

  useEffect(() => {
    if ((location.state as { notice?: string } | null)?.notice) navigate(location.pathname, { replace: true, state: null })
  }, [location, navigate])

  useEffect(() => {
    let alive = true
    sellerProductService
      .getMyProduct(productId)
      .then((data) => alive && setDetail(data))
      .catch((cause) => alive && setError({ status: cause instanceof ApiError ? cause.status : 0, message: getErrorMessage(cause) }))
    return () => { alive = false }
  }, [productId])

  if (error) {
    return (
      <EmptyBlock icon={error.status === 404 ? 'search_off' : 'cloud_off'} title={error.status === 404 ? 'Không tìm thấy sản phẩm' : 'Không tải được sản phẩm'} text={error.message}>
        <Link to="/seller/inventory" className={btnPrimary}>Về kho của tôi</Link>
      </EmptyBlock>
    )
  }
  if (!detail) return <div className="h-96 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />
  return <DetailView detail={detail} notice={notice} onDismiss={() => setNotice(null)} />
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3">
      <dt className="shrink-0 text-sm text-luna-body">{label}</dt>
      <dd className="min-w-0 break-words text-right text-sm font-medium text-luna-text">{children}</dd>
    </div>
  )
}

const muted = (t: string) => <span className="font-normal text-luna-muted">{t}</span>

function DetailView({ detail, notice, onDismiss }: { detail: SellerProductDetail; notice: string | null; onDismiss: () => void }) {
  const { product, revision } = detail
  const navigate = useNavigate()
  const [consignOpen, setConsignOpen] = useState(false)
  const [consignment, setConsignment] = useState<ConsignmentSummary | null | undefined>(undefined)
  const consignable = detail.inventory_type === 'CONSIGNMENT' && detail.status === 'APPROVED'

  useEffect(() => {
    if (!consignable) return
    let alive = true
    consignmentService
      .listConsignments()
      .then((res) => alive && setConsignment(res.data.find((c) => c.product_id === detail.product_id && c.status !== 'WITHDRAWN') ?? null))
      .catch(() => alive && setConsignment(null))
    return () => { alive = false }
  }, [consignable, detail.product_id])

  const pending = detail.status === 'PENDING_REVIEW'
  const revisionPending = revision?.status === 'PENDING_REVIEW'
  // Hàng đang khoá (phiên / hồ sơ ký gửi) mà thiếu số đo đóng gói: vẫn cho mở form để bổ sung số đo (bản sửa cần duyệt)
  const parcelMissing = [detail.product.shipping_weight_grams, detail.product.shipping_length_cm, detail.product.shipping_width_cm, detail.product.shipping_height_cm].some((v) => v == null)
  const parcelFill = !!detail.locked_reason && detail.status === 'APPROVED' && parcelMissing && !revisionPending
  const editable = (!pending && !revisionPending && !detail.locked_reason) || parcelFill
  const editTo = `/seller/inventory/${encodeURIComponent(detail.product_id)}/edit`
  const editLabel = parcelFill ? 'Bổ sung số đo đóng gói' : detail.status === 'REJECTED' ? 'Sửa và gửi lại' : revision?.status === 'REJECTED' ? 'Sửa bản chỉnh sửa' : 'Chỉnh sửa'
  const backTo = `/seller/inventory${detail.inventory_type === 'CONSIGNMENT' ? '?kho=CONSIGNMENT' : ''}`

  return (
    <div className="flex flex-col gap-6">
      <Link to={backTo} className="flex items-center gap-1.5 self-start text-sm text-luna-body hover:text-luna-primary"><Icon name="arrow_back" className="text-base" />Kho của tôi</Link>
      <PageHeader
        trail={['Kênh người bán', 'Kho', KHO_LABEL[detail.inventory_type]]}
        title={product.name}
        text={<span className="flex flex-wrap items-center gap-2 pt-1"><ProductStatusChips status={detail.status} submissionNo={detail.submission_no} revisionStatus={revision?.status ?? null} locked={detail.locked_reason != null} /><span className="luna-num text-xs">Mã {detail.product_id}</span></span>}
        aside={editable ? <Link to={editTo} className={btnPrimary}><Icon name="edit" className="text-base" />{editLabel}</Link> : undefined}
      />

      {notice && <Banner tone="ok" icon="check_circle" action={<button type="button" onClick={onDismiss} className={btnGhost}>Đóng</button>}>{notice}</Banner>}
      {detail.status === 'REJECTED' && (
        <Banner tone="alert" icon="cancel" title="Hồ sơ không đạt yêu cầu">
          {detail.reject_reason || 'Xem phản hồi trong lịch sử thẩm định bên dưới.'}
        </Banner>
      )}
      {pending && (
        <Banner tone="warn" icon="hourglass_top" title="Đang chờ bộ phận thẩm định">
          Gửi {relativeDay(detail.submitted_at, true)}. Sản phẩm chưa hiển thị công khai và chưa sửa được cho tới khi có kết quả.
        </Banner>
      )}
      {consignable && consignment === null && (
        <Banner tone="info" icon="gavel" title="Sản phẩm đã vào kho ký gửi" action={<button type="button" onClick={() => setConsignOpen(true)} className={btnPrimary}>Đăng ký ký gửi</button>}>
          Sản phẩm chưa lên đấu giá. Đăng ký dịch vụ ký gửi Online hoặc Premium để bộ phận đấu giá định giá và lập phiên.
        </Banner>
      )}
      {consignable && consignment && (
        <Banner tone="info" icon="move_to_inbox" title="Đang trong quy trình ký gửi" action={<Link to={`/seller/consignments/${encodeURIComponent(consignment.consignment_id)}`} className={btnGhost}>Xem hồ sơ ký gửi</Link>}>
          Theo dõi đề xuất giá, phí dịch vụ và lịch phiên trong hồ sơ ký gửi.
        </Banner>
      )}
      {detail.locked_reason && <Banner tone="info" icon="lock" title="Đang khoá chỉnh sửa">{detail.locked_reason}</Banner>}
      {revision?.status === 'REJECTED' && (
        <Banner tone="alert" icon="cancel" title="Bản chỉnh sửa không đạt, bản đang bán vẫn giữ nguyên" action={editable ? <Link to={editTo} className={btnGhost}>Sửa bản chỉnh sửa</Link> : undefined}>
          {revision.reject_reason}
        </Banner>
      )}
      {revisionPending && (
        <Banner tone="warn" icon="hourglass_top" title="Bản chỉnh sửa đang chờ duyệt">
          Gửi {relativeDay(revision.submitted_at, true)}. Người mua vẫn thấy bản đang bán cho tới khi bản sửa được duyệt.
        </Banner>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
          <ProductGallery images={product.image_urls} title={product.name} />
          {revision && <RevisionDiff current={product} next={revision.payload} changed={revision.changed_fields} />}
          {detail.history.length > 0 && <SubmissionTimeline history={detail.history} />}
        </div>

        <aside className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-24 lg:col-span-5">
          <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)]">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-luna-text">{detail.status === 'APPROVED' ? 'Bản đang áp dụng' : 'Nội dung đã gửi'}</h2>
              <Pill tone="cyan" icon={detail.inventory_type === 'CONSIGNMENT' ? 'gavel' : 'storefront'}>{KHO_LABEL[detail.inventory_type]}</Pill>
            </div>
            {/* Kho Ký Gửi không có giá bán: giá sàn mong muốn khai báo khi gửi yêu cầu ký gửi */}
            {detail.inventory_type === 'DIRECT_SALE' && product.price != null && (
              <div className="mb-4 rounded-luna-sm border border-luna-primary/30 bg-luna-primary/5 px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">Giá bán niêm yết</p>
                <p className="luna-num mt-0.5 text-2xl font-bold text-luna-primary">{money(product.price)}</p>
              </div>
            )}
            <dl className="flex flex-col divide-y divide-luna-line/60 rounded-luna-sm border border-luna-line bg-luna-surface/50">
              <Info label="Danh mục">{product.category}</Info>
              <Info label="Thương hiệu">{product.brand ?? muted('Không khai báo')}</Info>
              <Info label="Serial"><span className="luna-num">{product.serial ?? muted('Không có')}</span></Info>
              <Info label="Số lượng"><span className="luna-num">{product.quantity}</span></Info>
              <Info label="Tình trạng">{product.condition ? <span className="block whitespace-pre-line text-left">{product.condition}</span> : muted('Không cung cấp')}</Info>
              <Info label="Cập nhật">{relativeDay(detail.updated_at, true)}</Info>
            </dl>
            <h3 className="mb-2 mt-5 text-[11px] font-semibold uppercase tracking-wider text-luna-body">Mô tả</h3>
            <p className="whitespace-pre-line break-words rounded-luna-sm border border-luna-line bg-luna-surface/50 p-4 text-sm leading-relaxed text-luna-body">{product.description}</p>
          </section>
        </aside>
      </div>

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
    </div>
  )
}
