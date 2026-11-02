import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Alert } from '../components/common/Alert'
import { Eyebrow } from '../components/common/Eyebrow'
import { Icon } from '../components/common/Icon'
import { LotGallery } from '../components/lot/LotGallery'
import { ApproveAuctionDialog } from '../components/staff/ApproveAuctionDialog'
import { RejectAuctionDialog } from '../components/staff/RejectAuctionDialog'
import { ReviewChecklist } from '../components/staff/ReviewChecklist'
import { SellerReviewSection } from '../components/staff/SellerReviewSection'
import { ApiError, getErrorMessage } from '../services/apiError'
import { staffAuctionService } from '../services/staffAuctionService'
import type { AuctionReviewDetail } from '../types/staffAuction'
import { formatDateTime, formatReviewTime, formatVnd } from '../utils/format'
import { STAFF_REVIEW_PATH } from '../utils/staffPaths'


const STATUS_LABEL: Record<string, string> = {
  PENDING_REVIEW: 'Waiting for review',
  SCHEDULED: 'Approved · Scheduled',
  REJECTED: 'Rejected',
  ACTIVE: 'Active',
  ENDED: 'Ended',
  CANCELLED: 'Cancelled',
  DRAFT: 'Draft',
}

type Dialog = 'approve' | 'reject' | null

function Spec({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-widest text-stone-500">{label}</dt>
      <dd className="mt-1 break-words text-sm text-stone-200">{value}</dd>
      {note && <dd className="mt-0.5 text-xs text-amber-300/80">{note}</dd>}
    </div>
  )
}

/** Hàng đợi kèm bộ lọc lúc mở phiên (trang hàng đợi gửi qua router state); mặc định là hàng đợi trống bộ lọc. */
function useQueueTarget(): string {
  const returnTo = (useLocation().state as { returnTo?: unknown } | null)?.returnTo
  return typeof returnTo === 'string' && (returnTo === STAFF_REVIEW_PATH || returnTo.startsWith(`${STAFF_REVIEW_PATH}?`))
    ? returnTo
    : STAFF_REVIEW_PATH
}

function BackLink({ to }: { to: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2 text-sm font-semibold text-amber-300 transition hover:text-amber-200">
      <Icon name="arrow_back" className="text-base" /> Back to Auction Review
    </Link>
  )
}

export function StaffAuctionDetailPage() {
  const { auctionId = '' } = useParams()
  // key: đổi phiên thì khởi tạo lại toàn bộ state
  return <StaffAuctionDetail key={auctionId} auctionId={auctionId} />
}

function StaffAuctionDetail({ auctionId }: { auctionId: string }) {
  const navigate = useNavigate()
  const queueTarget = useQueueTarget()
  const [auction, setAuction] = useState<AuctionReviewDetail | null>(null)
  const [loadError, setLoadError] = useState<{ status: number; message: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [busy, setBusy] = useState(false)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    staffAuctionService
      .getAuction(auctionId)
      .then((data) => {
        if (!active) return
        setAuction(data)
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
  }, [auctionId, reloadKey])

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])
  const closeDialog = useCallback(() => {
    setDialog(null)
    setDialogError(null)
  }, [])

  function handleFailure(cause: unknown) {
    const message = getErrorMessage(cause)
    const status = cause instanceof ApiError ? cause.status : 0
    if (status === 403 || status === 404 || status === 409) {
      // Lỗi nghiệp vụ: đóng hộp thoại và báo ngay trên trang
      setDialog(null)
      setDialogError(null)
      setActionError(message)
      // Người khác đã xử lý trước: tải lại để hiện trạng thái hiện tại
      if (status === 409 && /not waiting for review/i.test(message)) reload()
    } else {
      // Lỗi tạm thời (mạng, 5xx): giữ hộp thoại để thử lại
      setDialogError(message)
    }
    setBusy(false)
  }

  async function decide(action: () => Promise<unknown>, notice: string) {
    setBusy(true)
    setDialogError(null)
    setActionError(null)
    try {
      await action()
      navigate(queueTarget, { state: { notice } })
    } catch (cause) {
      handleFailure(cause)
    }
  }

  if (loading) {
    return <p className="text-sm text-stone-400">Loading auction…</p>
  }

  if (!auction) {
    const notFound = loadError?.status === 404
    return (
      <section className="flex flex-col items-start gap-4 rounded-xl border border-zinc-800/60 bg-stone-900 p-8">
        <h1 className="font-display text-3xl text-stone-100">{notFound ? 'Auction not found' : 'Could not load this auction'}</h1>
        <p className="break-words text-sm text-stone-400">
          {notFound ? `Auction ${auctionId} does not exist or was removed.` : loadError?.message}
        </p>
        <div className="flex flex-wrap items-center gap-4">
          {!notFound && (
            <button
              type="button"
              onClick={() => {
                setLoading(true)
                reload()
              }}
              className="rounded-md border border-amber-300/50 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-amber-300 transition hover:bg-amber-300/10"
            >
              Try again
            </button>
          )}
          <BackLink to={queueTarget} />
        </div>
      </section>
    )
  }

  return (
    <AuctionDetail
      auction={auction}
      queueTarget={queueTarget}
      actionError={actionError}
      dialog={dialog}
      busy={busy}
      dialogError={dialogError}
      onOpen={(next) => {
        setActionError(null)
        setDialog(next)
      }}
      onClose={closeDialog}
      onApprove={() =>
        void decide(
          () => staffAuctionService.approveAuction(auction.auction_id),
          `Approved "${auction.product_name}". It is now scheduled and visible to buyers.`,
        )
      }
      onReject={(reason) =>
        void decide(
          () => staffAuctionService.rejectAuction(auction.auction_id, reason),
          `Rejected "${auction.product_name}". The seller can edit it and submit again.`,
        )
      }
    />
  )
}

function AuctionDetail({
  auction,
  queueTarget,
  actionError,
  dialog,
  busy,
  dialogError,
  onOpen,
  onClose,
  onApprove,
  onReject,
}: {
  auction: AuctionReviewDetail
  queueTarget: string
  actionError: string | null
  dialog: Dialog
  busy: boolean
  dialogError: string | null
  onOpen: (dialog: Exclude<Dialog, null>) => void
  onClose: () => void
  onApprove: () => void
  onReject: (reason: string) => void
}) {
  const pending = auction.status === 'PENDING_REVIEW'
  const images = auction.image_urls.map((url) => ({ url, caption: '' }))

  return (
    <>
      <BackLink to={queueTarget} />
      <header className="flex flex-col gap-2">
        <Eyebrow>{`STAFF CONSOLE · AUCTION #${auction.auction_id}`}</Eyebrow>
        <h1 className="break-words font-display text-3xl font-normal text-stone-200 sm:text-4xl">{auction.product_name}</h1>
        <p>
          <span className="inline-flex items-center rounded-sm bg-amber-300/10 px-2 py-1 text-xs font-semibold uppercase tracking-wider text-amber-300">
            {STATUS_LABEL[auction.status] ?? auction.status}
          </span>
        </p>
      </header>

      {actionError && <Alert>{actionError}</Alert>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="min-w-0">
          <LotGallery images={images} title={auction.product_name} />
        </div>

        <section className="flex min-w-0 flex-col gap-5 rounded-xl border border-zinc-800/60 bg-stone-900 p-5 sm:p-6">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Spec label="Category" value={auction.category ?? 'Uncategorized'} />
            <Spec label="Brand" value={auction.brand ?? '—'} />
            <Spec label="Seller" value={auction.seller_name ?? 'Unknown'} />
            <Spec label="Starting price" value={formatVnd(auction.starting_price)} />
            <Spec label="Buy now" value={auction.buy_now_price != null ? formatVnd(auction.buy_now_price) : 'None'} />
            <Spec
              label="Reserve"
              value={auction.reserve_price != null ? formatVnd(auction.reserve_price) : 'None'}
              note="Visible to staff only"
            />
            <Spec label="Bid increment" value={formatVnd(auction.bid_increment)} />
            <Spec label="Required deposit" value={formatVnd(auction.required_deposit)} />
            <Spec label="Starts" value={formatDateTime(auction.start_time)} />
            <Spec label="Ends" value={formatDateTime(auction.end_time)} />
            <Spec label="Submitted" value={formatReviewTime(auction.submitted_at ?? auction.created_at)} />
            {auction.reviewed_at && <Spec label="Reviewed" value={formatDateTime(auction.reviewed_at)} />}
          </dl>

          <div className="border-t border-white/10 pt-5">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-stone-500">Description</h2>
            <p className="mt-2 whitespace-pre-line break-words text-sm leading-6 text-stone-300">
              {auction.description || 'No description provided.'}
            </p>
          </div>

          {auction.reject_reason && (
            <p className="break-words rounded-lg border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-300">
              Rejected{auction.reviewed_at ? ` on ${formatDateTime(auction.reviewed_at)}` : ''}: {auction.reject_reason}
            </p>
          )}

          <SellerReviewSection seller={auction.seller} />

          {pending && <ReviewChecklist />}

          <div className="border-t border-white/10 pt-5">
            {pending ? (
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onOpen('approve')}
                  className="nx-gold min-h-11 rounded-md bg-amber-300 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-yellow-950 transition hover:bg-amber-200"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => onOpen('reject')}
                  className="min-h-11 rounded-md border border-red-400/50 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-red-300 transition hover:bg-red-500/10"
                >
                  Reject
                </button>
              </div>
            ) : (
              <p className="text-sm text-stone-400">This auction is no longer waiting for review, so no decision can be made.</p>
            )}
          </div>
        </section>
      </div>

      {dialog === 'approve' && (
        <ApproveAuctionDialog
          title={auction.product_name}
          startTime={formatDateTime(auction.start_time)}
          busy={busy}
          error={dialogError}
          onCancel={onClose}
          onConfirm={onApprove}
        />
      )}
      {dialog === 'reject' && (
        <RejectAuctionDialog title={auction.product_name} busy={busy} error={dialogError} onCancel={onClose} onConfirm={onReject} />
      )}
    </>
  )
}
