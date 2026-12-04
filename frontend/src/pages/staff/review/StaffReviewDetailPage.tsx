import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { ApproveSuccess } from '../../../components/staff/review/ApproveSuccess'
import { LeaseTimer } from '../../../components/staff/common/LeaseTimer'
import { RejectReviewDialog } from '../../../components/staff/common/RejectReviewDialog'
import { ReviewChecklist } from '../../../components/staff/review/ReviewChecklist'
import { ReviewGallery } from '../../../components/staff/review/ReviewGallery'
import { chipCoral, chipCyan, chipLight, chipMuted, reviewCard, reviewCardTitle, reviewTile } from '../../../components/staff/review/reviewStyles'
import { SellerReviewSection } from '../../../components/staff/review/SellerReviewSection'
import { SubmissionHistory } from '../../../components/staff/review/SubmissionHistory'
import { VersionDiffSection } from '../../../components/staff/review/VersionDiffSection'
import { useCountdown } from '../../../hooks/useCountdown'
import { ApiError, getErrorMessage } from '../../../services/apiError'
import { reviewTaskService } from '../../../services/reviewTaskService'
import { useAuth } from '../../../state/authStore'
import type { CriterionKey, ReviewRequestDetail } from '../../../types/reviewTask'
import { formatCount, formatDong, formatViDateTime } from '../../../utils/format'
import { hasPermission } from '../../../utils/permissions'
import {
  DIRECT_DESCRIPTION_MAX,
  DIRECT_DESCRIPTION_MIN,
  IMAGE_MAX,
  IMAGE_MIN,
  INVENTORY_LABEL,
  REQUEST_TYPE_LABEL,
  criteriaFor,
} from '../../../utils/reviewCriteria'
import { STAFF_REVIEW_PATH } from '../../../utils/staffPaths'
import { backToMyTasks } from '../../../components/staff/common/backToMyTasks'
import { sameUser } from '../../../utils/sameUser'

const STATUS_LABEL: Record<ReviewRequestDetail['status'], string> = {
  PENDING_REVIEW: 'Chờ nhận',
  IN_REVIEW: 'Đang kiểm duyệt',
  APPROVED: 'Đã phê duyệt',
  REJECTED: 'Không đạt',
}

/** Hàng đợi kèm bộ lọc lúc mở hồ sơ (trang hàng đợi gửi qua router state). */
function useQueueTarget(): string {
  const returnTo = (useLocation().state as { returnTo?: unknown } | null)?.returnTo
  return typeof returnTo === 'string' && (returnTo === STAFF_REVIEW_PATH || returnTo.startsWith(`${STAFF_REVIEW_PATH}?`))
    ? returnTo
    : STAFF_REVIEW_PATH
}

function BackLink({ to }: { to: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1.5 text-xs font-medium text-luna-muted transition hover:text-luna-primary">
      <Icon name="arrow_back" className="text-sm!" /> Hàng đợi chung
    </Link>
  )
}

function Banner({ tone, children, action }: { tone: 'error' | 'info'; children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex flex-col gap-2 rounded-xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
        tone === 'error' ? 'border-luna-danger/50 bg-luna-danger-fill text-luna-danger' : 'border-luna-primary/25 bg-luna-primary/[0.06] text-luna-text'
      }`}
    >
      <p className="flex items-center gap-2.5 text-sm font-semibold">
        <Icon name={tone === 'error' ? 'warning' : 'visibility'} className="text-lg!" />
        {children}
      </p>
      {action}
    </div>
  )
}

function InfoRow({ label, children, accent = false }: { label: ReactNode; children: ReactNode; accent?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <dt className="flex shrink-0 items-center gap-2 text-xs text-luna-muted">{label}</dt>
      <dd className={`min-w-0 break-words text-right text-xs font-semibold ${accent ? 'text-luna-primary' : 'text-luna-text'}`}>{children}</dd>
    </div>
  )
}

export function StaffReviewDetailPage() {
  const { requestId = '' } = useParams()
  // key: đổi hồ sơ thì khởi tạo lại toàn bộ state
  return <StaffReviewDetail key={requestId} requestId={requestId} />
}

function StaffReviewDetail({ requestId }: { requestId: string }) {
  const navigate = useNavigate()
  const queueTarget = useQueueTarget()
  const { user } = useAuth()
  const [request, setRequest] = useState<ReviewRequestDetail | null>(null)
  const [loadError, setLoadError] = useState<{ status: number; message: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const [busy, setBusy] = useState<'claim' | 'release' | 'approve' | 'reject' | null>(null)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [lostLease, setLostLease] = useState(false)
  const [approved, setApproved] = useState<ReviewRequestDetail | null>(null)

  useEffect(() => {
    let active = true
    reviewTaskService
      .getReviewRequest(requestId)
      .then((data) => {
        if (!active) return
        setRequest(data)
        setLoadError(null)
        setLoading(false)
      })
      .catch((cause) => {
        if (!active) return
        setLoadError({ status: cause instanceof ApiError ? cause.status : 0, message: getErrorMessage(cause) })
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [requestId, reloadKey])

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])
  const closeReject = useCallback(() => {
    setRejectOpen(false)
    setDialogError(null)
  }, [])

  /** 403 = không còn giữ quyền (hết lease / bị thu hồi); 409 = trạng thái đã đổi; còn lại là lỗi tạm thời */
  function handleFailure(cause: unknown, inDialog: boolean) {
    const status = cause instanceof ApiError ? cause.status : 0
    const message = getErrorMessage(cause)
    setBusy(null)
    if (status === 403) {
      setRejectOpen(false)
      setLostLease(true)
      reload()
    } else if (status === 404 || status === 409 || !inDialog) {
      setRejectOpen(false)
      setDialogError(null)
      setActionError(message)
      if (status === 409) reload()
    } else {
      setDialogError(message)
    }
  }

  async function run(kind: 'claim' | 'release' | 'approve', action: () => Promise<void>) {
    setBusy(kind)
    setActionError(null)
    try {
      await action()
    } catch (cause) {
      handleFailure(cause, false)
    }
  }

  if (loading) return <p className="text-sm text-luna-muted">Đang tải hồ sơ…</p>

  if (!request) {
    const notFound = loadError?.status === 404
    return (
      <section className={`flex flex-col items-start gap-4 ${reviewCard}`}>
        <h1 className="bm-ui-title text-2xl text-luna-text">{notFound ? 'Không tìm thấy hồ sơ' : 'Không tải được hồ sơ'}</h1>
        <p className="break-words text-sm text-luna-muted">
          {notFound ? `Yêu cầu ${requestId} không tồn tại hoặc đã bị gỡ.` : loadError?.message}
        </p>
        <div className="flex flex-wrap items-center gap-4">
          {!notFound && (
            <button
              type="button"
              onClick={() => {
                setLoading(true)
                reload()
              }}
              className="nx-ghost min-h-10 px-4"
            >
              Thử lại
            </button>
          )}
          <BackLink to={queueTarget} />
        </div>
      </section>
    )
  }

  if (approved) return <ApproveSuccess request={approved} queueTarget={queueTarget} />

  return (
    <ReviewView
      // Mỗi lần claim mới là một lượt đánh giá mới: checklist bắt đầu lại từ đầu
      key={`${request.task.task_id}-${request.task.claimed_at ?? 'open'}`}
      request={request}
      userId={user?.user_id}
      canDecide={hasPermission(user, 'PRODUCT.APPROVE') && hasPermission(user, 'PRODUCT.REJECT')}
      canClaim={hasPermission(user, 'TASK.CLAIM')}
      queueTarget={queueTarget}
      busy={busy}
      lostLease={lostLease}
      actionError={actionError}
      onClaim={() =>
        void run('claim', async () => {
          await reviewTaskService.claimTask(request.task.task_id)
          setLostLease(false)
          setBusy(null)
          reload()
        })
      }
      onRelease={() =>
        void run('release', async () => {
          await reviewTaskService.releaseTask(request.task.task_id)
          navigate(queueTarget, { state: { notice: `Đã trả "${request.product.name}" về hàng đợi chung.` } })
        })
      }
      onApprove={() =>
        void run('approve', async () => {
          const result = await reviewTaskService.approveReview(request.request_id)
          setBusy(null)
          setApproved(result)
          backToMyTasks(`Đã phê duyệt "${request.product.name}".`)
        })
      }
      onOpenReject={() => {
        setActionError(null)
        setRejectOpen(true)
      }}
      rejectDialog={
        rejectOpen && (
          <RejectReviewDialog
            busy={busy === 'reject'}
            error={dialogError}
            onCancel={closeReject}
            onConfirm={async (reason) => {
              setBusy('reject')
              setDialogError(null)
              try {
                await reviewTaskService.rejectReview(request.request_id, reason)
                setRejectOpen(false)
                backToMyTasks(`Đã trả "${request.product.name}" về người bán kèm phản hồi.`)
              } catch (cause) {
                handleFailure(cause, true)
              }
            }}
          />
        )
      }
    />
  )
}

function ReviewView({
  request,
  userId,
  canDecide,
  canClaim,
  queueTarget,
  busy,
  lostLease,
  actionError,
  onClaim,
  onRelease,
  onApprove,
  onOpenReject,
  rejectDialog,
}: {
  request: ReviewRequestDetail
  userId: number | string | undefined
  canDecide: boolean
  canClaim: boolean
  queueTarget: string
  busy: 'claim' | 'release' | 'approve' | 'reject' | null
  lostLease: boolean
  actionError: string | null
  onClaim: () => void
  onRelease: () => void
  onApprove: () => void
  onOpenReject: () => void
  rejectDialog: ReactNode
}) {
  const { task, product } = request
  const [checked, setChecked] = useState<Partial<Record<CriterionKey, boolean>>>({})

  const decided = request.status === 'APPROVED' || request.status === 'REJECTED' || task.status === 'DONE'
  const holder = task.status === 'IN_PROGRESS' && userId != null && sameUser(task.assignee_id, userId)
  const otherHolder = task.status === 'IN_PROGRESS' && !holder
  const lease = useCountdown(holder ? (task.lease_expires_at ?? undefined) : undefined)
  const leaseExpired = holder && (lease?.done ?? false)
  const canAct = holder && !leaseExpired && !lostLease && canDecide && !decided

  const criteria = criteriaFor(request.inventory_type)
  const required = criteria.filter((c) => !request.locked_criteria.includes(c.key))
  const allChecked = required.every((c) => checked[c.key])

  const disabledReason = decided
    ? null
    : lostLease || leaseExpired
      ? 'Quyền xử lý đã hết hạn nên checklist bị khoá. Nhận lại task để tiếp tục.'
      : otherHolder
        ? `Hồ sơ đang được ${task.assignee_name ?? 'nhân viên khác'} xử lý — bạn chỉ có thể xem.`
        : !holder
          ? 'Bấm "Nhận xử lý" để bắt đầu đánh giá. Quyền xử lý 2 giờ chỉ bắt đầu khi bạn nhận thành công.'
          : !canDecide
            ? 'Tài khoản của bạn không có quyền phê duyệt hoặc từ chối sản phẩm.'
            : null

  const consign = request.inventory_type === 'CONSIGNMENT'
  const description = product.description.trim()
  const imageCount = product.image_urls.length
  const serialQtyInvalid = product.serial != null && product.quantity !== 1
  const descOutOfRange = !consign && (description.length < DIRECT_DESCRIPTION_MIN || description.length > DIRECT_DESCRIPTION_MAX)
  const imagesOutOfRange = imageCount < IMAGE_MIN || imageCount > IMAGE_MAX
  const dimmed = (lostLease || leaseExpired) && !decided

  return (
    <div className={`flex flex-col gap-6 ${decided ? '' : 'pb-24'}`}>
      {(lostLease || leaseExpired) && !decided && (
        <Banner
          tone="error"
          action={
            <Link to={queueTarget} className="shrink-0 text-xs font-bold text-luna-text underline-offset-4 hover:underline">
              Trở về hàng đợi chung →
            </Link>
          }
        >
          Quyền xử lý đã hết hạn. Hồ sơ đã được trả về hàng đợi chung.
        </Banner>
      )}
      {otherHolder && !decided && (
        <Banner tone="info" action={task.lease_expires_at ? <LeaseTimer expiresAt={task.lease_expires_at} compact /> : undefined}>
          Hồ sơ đang được {task.assignee_name ?? 'nhân viên khác'} xử lý. Bạn chỉ có thể theo dõi.
        </Banner>
      )}
      {actionError && <Banner tone="error">{actionError}</Banner>}

      <header className="flex flex-col gap-4 border-b border-white/5 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <BackLink to={queueTarget} />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="bm-ui-title break-words text-2xl text-luna-text sm:text-[1.75rem]">{product.name}</h1>
            <span className={chipCyan}>{INVENTORY_LABEL[request.inventory_type]}</span>
            <span className={chipLight}>{REQUEST_TYPE_LABEL[request.type]}</span>
            <span className={chipMuted}>Lần gửi {request.submission_no}</span>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          {decided ? (
            <span className={request.status === 'APPROVED' ? chipCyan : chipCoral}>{STATUS_LABEL[request.status]}</span>
          ) : holder && !lostLease ? (
            <>
              {task.lease_expires_at && <LeaseTimer expiresAt={task.lease_expires_at} />}
              {leaseExpired ? (
                <span className="inline-flex min-h-9 items-center rounded-lg border border-white/5 px-4 text-xs font-semibold text-luna-line">
                  Trả về hàng đợi
                </span>
              ) : (
                <button type="button" onClick={onRelease} disabled={busy !== null} className="nx-ghost inline-flex min-h-9 items-center px-4 text-xs!">
                  {busy === 'release' ? 'Đang trả…' : 'Trả về hàng đợi'}
                </button>
              )}
            </>
          ) : otherHolder ? (
            <span className={chipLight}>Đang xử lý: {task.assignee_name ?? 'nhân viên khác'}</span>
          ) : (
            <>
              <span className={chipMuted}>Quyền xử lý: Chưa nhận</span>
              {canClaim && (
                <button type="button" onClick={onClaim} disabled={busy !== null} className="nx-gold inline-flex min-h-9 items-center px-5 text-xs!">
                  {busy === 'claim' ? 'Đang nhận…' : 'Nhận xử lý'}
                </button>
              )}
            </>
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <ReviewGallery images={product.image_urls} title={product.name} dimmed={dimmed} />
          {request.type === 'EDIT' && request.current_version && (
            <VersionDiffSection current={request.current_version} next={product} changed={request.changed_fields} />
          )}
          <SellerReviewSection seller={request.seller} compact={dimmed} />
          {request.history.length > 1 && <SubmissionHistory history={request.history} />}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="product-info" className={reviewCard}>
            <h2 id="product-info" className={`border-b border-white/5 pb-4 ${reviewCardTitle}`}>Thông tin sản phẩm</h2>
            <dl className="mt-3">
              <InfoRow label="Tên">{product.name}</InfoRow>
              <InfoRow label="Khối lượng đóng gói (g)">{product.shipping_weight_grams ?? 'Chưa khai báo'}</InfoRow>
              <InfoRow label="Dài × rộng × cao đóng gói (cm)">{product.shipping_length_cm != null && product.shipping_width_cm != null && product.shipping_height_cm != null ? `${product.shipping_length_cm} × ${product.shipping_width_cm} × ${product.shipping_height_cm}` : 'Chưa khai báo'}</InfoRow>
              <InfoRow label="Danh mục">{product.category}</InfoRow>
              <InfoRow label="Kho">{INVENTORY_LABEL[request.inventory_type]}</InfoRow>
              <InfoRow label="Thương hiệu">{product.brand ?? <span className="font-normal text-luna-muted">Không khai báo</span>}</InfoRow>
              <InfoRow label="Serial" accent={product.serial != null}>
                {product.serial ?? <span className="font-normal text-luna-muted">Không có</span>}
              </InfoRow>
              <InfoRow
                label={
                  <>
                    Số lượng
                    {serialQtyInvalid && <span className={chipCoral}>Có Serial phải = 1</span>}
                  </>
                }
              >
                {formatCount(product.quantity)}
              </InfoRow>
              <InfoRow
                label={
                  <>
                    Tình trạng
                    {consign && !product.condition && <span className={chipCoral}>Bắt buộc</span>}
                  </>
                }
              >
                {product.condition ? <span className="whitespace-pre-line">{product.condition}</span> : (
                  <span className="font-normal text-luna-muted">{consign ? 'Chưa khai báo' : 'Không cung cấp (không bắt buộc)'}</span>
                )}
              </InfoRow>
              <InfoRow
                label={
                  <>
                    Số ảnh
                    {imagesOutOfRange && <span className={chipCoral}>Cần {IMAGE_MIN}–{IMAGE_MAX} ảnh</span>}
                  </>
                }
              >
                {formatCount(imageCount)} ảnh
              </InfoRow>
              <InfoRow label="Gửi lúc">{formatViDateTime(request.submitted_at)}</InfoRow>
              {request.sla_due_at && <InfoRow label="Hạn kiểm duyệt">{formatViDateTime(request.sla_due_at)}</InfoRow>}
            </dl>

            <div className="mt-4 flex items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 text-xs text-luna-muted">
                Mô tả
                {descOutOfRange && <span className={chipCoral}>Cần {DIRECT_DESCRIPTION_MIN}–{DIRECT_DESCRIPTION_MAX} ký tự</span>}
              </h3>
              <span className="text-[0.6875rem] text-luna-line">{formatCount(description.length)} ký tự</span>
            </div>
            <p className={`mt-2 whitespace-pre-line break-words p-3.5 text-xs leading-5 text-luna-body ${reviewTile}`}>
              {description || 'Người bán chưa nhập mô tả.'}
            </p>

            {!consign && product.price != null && (
              <div className="mt-5 border-t border-white/5 pt-4">
                <div className="flex items-end justify-between gap-4">
                  <span className="text-xs text-luna-muted">Giá bán</span>
                  <span className="text-xl font-bold text-luna-text tabular-nums">{formatDong(product.price)}</span>
                </div>
                <p className="mt-1 text-right text-[0.6875rem] text-luna-muted">Chỉ xem để đối chiếu hồ sơ — không thuộc tiêu chí kiểm duyệt.</p>
              </div>
            )}

            {decided && (
              <p
                className={`mt-4 break-words rounded-lg border p-3 text-xs leading-5 ${
                  request.status === 'APPROVED' ? 'border-luna-primary/30 bg-luna-primary/[0.06] text-luna-primary-soft' : 'border-luna-danger/30 bg-luna-danger-fill/60 text-luna-danger'
                }`}
              >
                {request.status === 'APPROVED' ? 'Đã phê duyệt' : 'Không đạt yêu cầu'}
                {request.reviewed_at ? ` lúc ${formatViDateTime(request.reviewed_at)}` : ''}
                {request.reject_reason ? `: ${request.reject_reason}` : '.'}
              </p>
            )}
          </section>

          {!decided && (
            <ReviewChecklist
              inventory={request.inventory_type}
              checked={checked}
              locked={request.locked_criteria}
              disabledReason={disabledReason}
              onToggle={(key, value) => setChecked((prev) => ({ ...prev, [key]: value }))}
            />
          )}
        </div>
      </div>

      {!decided && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/5 bg-luna-surface/95 backdrop-blur lg:left-64">
          <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-8">
            <button
              type="button"
              onClick={onOpenReject}
              disabled={!canAct || busy !== null}
              className={`min-h-10 rounded-lg border px-5 text-sm font-bold transition ${
                canAct ? 'border-luna-danger text-luna-danger hover:bg-luna-danger/10 disabled:opacity-60' : 'cursor-not-allowed border-luna-line text-luna-muted'
              }`}
            >
              Không đạt yêu cầu
            </button>
            <button
              type="button"
              onClick={onApprove}
              disabled={!canAct || !allChecked || busy !== null}
              title={canAct && !allChecked ? `Đánh dấu đủ ${required.length} mục checklist để phê duyệt` : undefined}
              className={
                canAct && allChecked
                  ? 'nx-gold min-h-10 px-6'
                  : 'min-h-10 cursor-not-allowed rounded-lg bg-luna-card px-6 text-sm font-bold text-luna-muted'
              }
            >
              {busy === 'approve' ? 'Đang phê duyệt…' : 'Phê duyệt'}
            </button>
          </div>
        </div>
      )}

      {rejectDialog}
    </div>
  )
}
