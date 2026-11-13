import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Eyebrow } from '../components/common/Eyebrow'
import { Icon } from '../components/common/Icon'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { LeaseTimer } from '../components/staff/LeaseTimer'
import { Photo } from '../components/staff/ReviewGallery'
import { reviewCard, reviewCardTitle } from '../components/staff/reviewStyles'
import { addressService } from '../services/addressService'
import { ApiError, getErrorMessage } from '../services/apiError'
import { winnerPaymentService } from '../services/winnerPaymentService'
import type { SavedAddress } from '../types/address'
import type { WinnerPayment } from '../types/winnerPayment'
import { formatDong, formatViDateTime } from '../utils/format'

const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`

/** Người thắng phiên trả phần còn lại (giá chốt − cọc) trong 24 giờ (BR-AUC-03); quá hạn mất cọc (BR-AUC-04). */
export function WinnerPaymentPage() {
  const { auctionId = '' } = useParams()
  return <WinnerPaymentView key={auctionId} auctionId={auctionId} />
}

function WinnerPaymentView({ auctionId }: { auctionId: string }) {
  const [payment, setPayment] = useState<WinnerPayment | null>(null)
  const [addresses, setAddresses] = useState<SavedAddress[]>([])
  const [addressId, setAddressId] = useState('')
  const [loadError, setLoadError] = useState<{ status: number; message: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Giữ nguyên key khi thử lại sau lỗi mạng để không bị trừ tiền hai lần
  const [key, setKey] = useState(newKey)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([winnerPaymentService.getWinnerPayment(auctionId), addressService.listAddresses().catch(() => [] as SavedAddress[])])
      .then(([data, list]) => {
        if (!active) return
        setPayment(data)
        setAddresses(list)
        setAddressId((current) => current || (list.find((a) => a.is_default) ?? list[0])?.address_id || '')
      })
      .catch((cause) => active && setLoadError({ status: cause instanceof ApiError ? cause.status : 0, message: getErrorMessage(cause) }))
    return () => {
      active = false
    }
  }, [auctionId, reloadKey])

  async function pay() {
    if (!payment || !addressId) return
    setBusy(true)
    setError(null)
    try {
      const result = await winnerPaymentService.payWinner(auctionId, { method: 'VNPAY', address_id: addressId }, key)
      if (result.payment_url) {
        window.location.assign(result.payment_url)
        return
      }
      setKey(newKey())
      setReloadKey((k) => k + 1)
    } catch (cause) {
      setError(getErrorMessage(cause))
      if (cause instanceof ApiError && cause.status >= 400 && cause.status < 500) {
        setKey(newKey())
        setReloadKey((k) => k + 1)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto flex w-full max-w-[880px] flex-col gap-6 px-4 py-10 sm:px-8">
        <Link to={`/auction/${encodeURIComponent(auctionId)}`} className="inline-flex items-center gap-1.5 self-start text-xs font-medium text-stone-400 transition hover:text-amber-300">
          <Icon name="arrow_back" className="text-sm!" /> Về phiên đấu giá
        </Link>
        <header className="flex flex-col gap-2">
          <Eyebrow>THANH TOÁN NGƯỜI THẮNG</Eyebrow>
          <h1 className="bm-ui-title text-3xl text-stone-50">Thanh toán phiên đấu giá</h1>
          <p className="text-sm text-stone-400">Thanh toán phần còn lại sau khi cấn trừ tiền cọc, trong vòng 24 giờ kể từ lúc chốt phiên.</p>
        </header>

        {loadError ? (
          <div role="alert" className={reviewCard}>
            <p className="text-sm text-red-300">{loadError.message}</p>
          </div>
        ) : !payment ? (
          <p className="text-sm text-stone-400">Đang tải…</p>
        ) : (
          <>
            <section className={`flex items-center gap-4 ${reviewCard}`}>
              {payment.image_url ? (
                <Photo url={payment.image_url} alt="" className="size-16 shrink-0 rounded-lg object-cover" />
              ) : (
                <span className="size-16 shrink-0 rounded-lg bg-[#0a2537]" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-bold text-stone-50">{payment.product_name}</p>
                <p className="text-xs text-stone-500">Hạn thanh toán: {formatViDateTime(payment.payment_due_at)}</p>
              </div>
              {payment.status === 'AWAITING_PAYMENT' && <LeaseTimer expiresAt={payment.payment_due_at} />}
            </section>

            <section className={reviewCard}>
              <h2 className={reviewCardTitle}>Số tiền</h2>
              <dl className="mt-4 flex flex-col gap-2.5 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-stone-400">Giá chốt</dt>
                  <dd className="font-semibold text-stone-100 tabular-nums">{formatDong(payment.winning_price)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-stone-400">Tiền cọc đã khoá (cấn trừ)</dt>
                  <dd className="text-stone-200 tabular-nums">−{formatDong(payment.deposit_applied)}</dd>
                </div>
                <div className="flex justify-between gap-4 border-t border-white/5 pt-3">
                  <dt className="font-semibold text-stone-100">Còn phải thanh toán</dt>
                  <dd className="text-2xl font-bold text-amber-300 tabular-nums">{formatDong(payment.remaining_amount)}</dd>
                </div>
              </dl>
            </section>

            {payment.status === 'PAID' ? (
              <div role="status" className="rounded-xl border border-amber-300/30 bg-amber-300/[0.07] px-4 py-4 text-sm text-amber-200">
                <p className="font-bold">Đã thanh toán{payment.paid_at ? ` lúc ${formatViDateTime(payment.paid_at)}` : ''}.</p>
                <p className="mt-1 text-stone-300">Người bán (hoặc kho Luna Cyana với hàng Premium) sẽ chuẩn bị và giao hàng cho bạn.</p>
              </div>
            ) : payment.status === 'TRANSACTION_NOT_COMPLETED' ? (
              <div role="alert" className="rounded-xl border border-red-400/50 bg-red-900 px-4 py-4 text-sm text-red-300">
                <p className="font-bold text-red-400">Đã quá hạn thanh toán</p>
                <p className="mt-1">Giao dịch không hoàn tất: tiền cọc bị tịch thu và tài khoản bị trừ 20 điểm uy tín.</p>
              </div>
            ) : (
              <section className={reviewCard}>
                <h2 className={reviewCardTitle}>Nhận hàng và thanh toán</h2>
                {addresses.length === 0 ? (
                  <p className="mt-3 text-sm text-stone-400">
                    Bạn chưa có địa chỉ nhận hàng.{' '}
                    <Link to="/buyer/profile" className="font-semibold text-amber-300 hover:underline">
                      Thêm địa chỉ
                    </Link>{' '}
                    rồi quay lại trang này.
                  </p>
                ) : (
                  <fieldset className="mt-4 flex flex-col gap-2">
                    <legend className="mb-2 text-xs font-bold text-stone-100">Địa chỉ nhận hàng</legend>
                    {addresses.map((a) => (
                      <label
                        key={a.address_id}
                        className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-sm transition ${
                          addressId === a.address_id ? 'border-amber-300/60 bg-amber-300/[0.06]' : 'border-white/5 bg-[#0a2537] hover:border-amber-300/30'
                        }`}
                      >
                        <input type="radio" name="address" value={a.address_id} checked={addressId === a.address_id} onChange={() => setAddressId(a.address_id)} className="mt-1 accent-amber-300" />
                        <span>
                          <span className="block font-semibold text-stone-100">
                            {a.receiver_name} · {a.receiver_phone}
                          </span>
                          <span className="block text-xs text-stone-400">
                            {[a.street_detail, a.ward, a.district, a.province].filter(Boolean).join(', ')}
                          </span>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                )}
                <p className="mt-4 flex items-center gap-2 text-xs text-stone-400">
                  <Icon name="credit_card" className="text-base!" /> Thanh toán qua VNPAY
                </p>
                {error && (
                  <p role="alert" className="mt-3 rounded-lg border border-red-400/40 bg-red-900/70 px-3 py-2 text-sm text-red-300">
                    {error}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => void pay()}
                  disabled={busy || !addressId}
                  className="nx-gold mt-5 inline-flex min-h-11 w-full items-center justify-center px-6"
                >
                  {busy ? 'Đang chuyển tới VNPAY…' : `Thanh toán ${formatDong(payment.remaining_amount)}`}
                </button>
              </section>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  )
}
