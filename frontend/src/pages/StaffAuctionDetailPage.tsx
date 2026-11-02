import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert } from '../components/common/Alert'
import { Eyebrow } from '../components/common/Eyebrow'
import { Icon } from '../components/common/Icon'
import { ProductImage } from '../components/common/ProductImage'
import { ApproveAuctionDialog } from '../components/staff/ApproveAuctionDialog'
import { RejectAuctionDialog } from '../components/staff/RejectAuctionDialog'
import { ApiError, getErrorMessage } from '../services/apiError'
import { staffAuctionService } from '../services/staffAuctionService'
import type { AuctionReview } from '../types/staffAuction'
import { formatDateTime, formatVnd } from '../utils/format'

const QUEUE_PATH = '/staff/auctions'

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

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-widest text-stone-500">{label}</dt>
      <dd className="mt-1 break-words text-sm text-stone-200">{value}</dd>
    </div>
  )
}

function BackLink() {
  return (
    <Link to={QUEUE_PATH} className="inline-flex items-center gap-2 text-sm font-semibold text-amber-300 transition hover:text-amber-200">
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
  const [auction, setAuction] = useState<AuctionReview | null>(null)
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
      navigate(QUEUE_PATH, { state: { notice } })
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
          <BackLink />
        </div>
      </section>
    )
  }

  return (
    <AuctionDetail
      auction={auction}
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
          `Approved "${auction.title}". It is now scheduled and visible to buyers.`,
        )
      }
      onReject={(reason) =>
        void decide(
          () => staffAuctionService.rejectAuction(auction.auction_id, reason),
          `Rejected "${auction.title}". The seller can edit it and submit again.`,
        )
      }
    />
  )
}

function AuctionDetail({
  auction,
  actionError,
  dialog,
  busy,
  dialogError,
  onOpen,
  onClose,
  onApprove,
  onReject,
}: {
  auction: AuctionReview
  actionError: string | null
  dialog: Dialog
  busy: boolean
  dialogError: string | null
  onOpen: (dialog: Exclude<Dialog, null>) => void
  onClose: () => void
  onApprove: () => void
  onReject: (reason: string) => void
}) {
  const [selected, setSelected] = useState(0)
  const pending = auction.status === 'PENDING_REVIEW'
  const images = auction.image_urls
  const current = Math.min(selected, Math.max(0, images.length - 1))

  return (
    <>
      <BackLink />
      <header className="flex flex-col gap-2">
        <Eyebrow>{`STAFF CONSOLE · AUCTION #${auction.auction_id}`}</Eyebrow>
        <h1 className="break-words font-display text-3xl font-normal text-stone-200 sm:text-4xl">{auction.title}</h1>
        <p>
          <span className="inline-flex items-center rounded-sm bg-amber-300/10 px-2 py-1 text-xs font-semibold uppercase tracking-wider text-amber-300">
            {STATUS_LABEL[auction.status] ?? auction.status}
          </span>
        </p>
      </header>

      {actionError && <Alert>{actionError}</Alert>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="min-w-0">
          <div className="relative aspect-square overflow-hidden rounded-xl border border-zinc-800/60 bg-stone-950">
            <ProductImage src={images[current]} alt={auction.product_name} />
          </div>
          {images.length > 1 && (
            <ul className="mt-3 grid grid-cols-5 gap-2">
              {images.map((image, index) => (
                <li key={`${image}-${index}`}>
                  <button
                    type="button"
                    aria-label={`View image ${index + 1} of ${images.length}`}
                    aria-pressed={current === index}
                    onClick={() => setSelected(index)}
                    className={`relative block aspect-square w-full overflow-hidden rounded-md border bg-stone-950 transition ${
                      current === index ? 'border-amber-300' : 'border-zinc-800/60 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <ProductImage src={image} alt="" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <section className="flex min-w-0 flex-col gap-5 rounded-xl border border-zinc-800/60 bg-stone-900 p-5 sm:p-6">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Spec label="Product" value={auction.product_name} />
            <Spec label="Category" value={auction.category ?? 'Uncategorized'} />
            <Spec label="Brand" value={auction.brand ?? '—'} />
            <Spec label="Seller" value={auction.seller_name ?? 'Unknown'} />
            <Spec label="Starting price" value={formatVnd(auction.starting_price)} />
            <Spec label="Buy now" value={auction.buy_now_price != null ? formatVnd(auction.buy_now_price) : 'None'} />
            <Spec label="Reserve" value={auction.reserve_price != null ? formatVnd(auction.reserve_price) : 'None'} />
            <Spec label="Starts" value={formatDateTime(auction.start_time)} />
            <Spec label="Ends" value={formatDateTime(auction.end_time)} />
            <Spec label="Submitted" value={formatDateTime(auction.created_at)} />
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
          title={auction.title}
          startTime={formatDateTime(auction.start_time)}
          busy={busy}
          error={dialogError}
          onCancel={onClose}
          onConfirm={onApprove}
        />
      )}
      {dialog === 'reject' && (
        <RejectAuctionDialog title={auction.title} busy={busy} error={dialogError} onCancel={onClose} onConfirm={onReject} />
      )}
    </>
  )
}
