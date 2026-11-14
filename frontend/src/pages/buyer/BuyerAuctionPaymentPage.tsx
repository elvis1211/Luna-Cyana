import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { notifyWalletChanged } from '../../components/buyer/buyerShell'
import { Banner, PageHeader, Pill } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, inputCls, labelCls, relativeDay } from '../../components/buyer/buyerStyles'
import { addressKey, checkoutTotal, prepareLotCheckout } from '../../components/buyer/checkout/checkoutFlow'
import { Ledger } from '../../components/buyer/room/RoomDialogs'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { GhnAddressFields } from '../../components/payment/GhnAddressFields'
import { Icon } from '../../components/common/Icon'
import { useCountdown } from '../../hooks/useCountdown'
import { addressService } from '../../services/addressService'
import { getErrorMessage } from '../../services/apiError'
import { auctionRoomService } from '../../services/auctionRoomService'
import { getGhnQuote, getPaymentOptions, submitPayment } from '../../services/paymentService'
import { productService } from '../../services/productService'
import { isValidAddress, savedToDelivery } from '../../utils/address'
import { pad2 } from '../../utils/format'
import type { SavedAddress } from '../../types/address'
import type { AuctionDetail } from '../../types/auction'
import type { CheckoutSession, DeliveryAddress, PaymentMethod, PaymentOptions, ShippingOption } from '../../types/payment'

const PAY_HOURS = 24
const EMPTY: DeliveryAddress = { name: '', phone: '', street: '', city: '', district: '', ward: '' }

type Lot = { auction: AuctionDetail; name: string; image: string | null; category: string; won: boolean; winningBid: number }

/**
 * Thanh toán phiên đấu giá đã thắng (Thanh_toán_đấu_giá_buyer.html).
 * Nối luồng thật: POST /carts/items → PATCH /carts/selection → POST /payments/checkouts → shipping-quote (GHN) → pay (ví / VNPAY).
 */
export function BuyerAuctionPaymentPage() {
  const { auctionId = '' } = useParams()
  return (
    <BuyerLayout title="Thanh toán phiên đấu giá">
      <Payment key={auctionId} auctionId={auctionId} />
    </BuyerLayout>
  )
}

function Payment({ auctionId }: { auctionId: string }) {
  const navigate = useNavigate()
  const [lot, setLot] = useState<Lot | null>(null)
  const [session, setSession] = useState<CheckoutSession | null>(null)
  const [options, setOptions] = useState<PaymentOptions | null>(null)
  const [book, setBook] = useState<SavedAddress[]>([])
  const [addrChoice, setAddrChoice] = useState<string>('') // address_id hoặc 'new'
  const [custom, setCustom] = useState<DeliveryAddress>(EMPTY)
  const [method, setMethod] = useState<PaymentMethod>('vnpay')
  const [shippingId, setShippingId] = useState('')
  const [quote, setQuote] = useState<{ key: string; option: ShippingOption } | null>(null)
  const [quoting, setQuoting] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fatal, setFatal] = useState('')
  const [loading, setLoading] = useState(true)
  const lock = useRef(false)

  const start = useCallback(async (productId: string) => {
    const s = await prepareLotCheckout(productId)
    if (s.status === 'pending' || s.status === 'paid') { navigate('/buyer/payment', { replace: true }); return }
    setSession(s)
  }, [navigate])

  useEffect(() => {
    let alive = true
    ;(async () => {
      const room = await auctionRoomService.room(auctionId)
      const product = await productService.detail(room.auction.product_id)
      const leader = room.bids?.data[0]
      const won = room.auction.status === 'ENDED' && !!leader && leader.status === 'LEADING' && leader.is_mine
      const info: Lot = { auction: room.auction, name: product.productName, image: product.images?.[0]?.url ?? product.imageUrl ?? null, category: product.categoryName, won, winningBid: leader?.bid_amount ?? room.auction.current_price }
      if (!alive) return
      setLot(info)
      if (!won) return
      const [opts, rows] = await Promise.all([getPaymentOptions(), addressService.listAddresses().catch(() => [] as SavedAddress[])])
      if (!alive) return
      setOptions(opts)
      setBook(rows)
      const def = rows.find((r) => r.is_default) ?? rows[0]
      setAddrChoice(def ? def.address_id : 'new')
      const enabled = opts.methods.filter((m) => m.enabled).map((m) => m.id)
      setMethod(enabled.includes('vnpay') ? 'vnpay' : (enabled[0] ?? 'vnpay'))
      setShippingId(opts.shippingOptions.find((o) => o.enabled !== false)?.id ?? '')
      if (Date.parse(room.auction.end_time) + PAY_HOURS * 3_600_000 > Date.now()) await start(room.auction.product_id)
    })()
      .catch((e) => alive && setFatal(getErrorMessage(e)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [auctionId, start])

  const due = lot ? new Date(Date.parse(session?.items[0]?.deadline?.expires_at ?? '') || Date.parse(lot.auction.end_time) + PAY_HOURS * 3_600_000).toISOString() : undefined
  const dueLeft = useCountdown(due)
  const holdLeft = useCountdown(session?.status === 'ready' ? session.expiresAt : undefined)
  const overdue = !!dueLeft?.done

  const address: DeliveryAddress = addrChoice && addrChoice !== 'new' ? savedToDelivery(book.find((b) => b.address_id === addrChoice) ?? book[0]) : custom
  const aKey = addressKey(address)
  const ghnReady = isValidAddress(address) && !!address.district?.trim() && !!address.ward?.trim()
  const shippingOptions = options?.shippingOptions.filter((o) => o.enabled !== false) ?? []
  const baseShipping = shippingOptions.find((o) => o.id === shippingId)
  const shipping = shippingId === 'ghn' ? (quote?.key === aKey ? quote.option : null) : baseShipping ?? null
  const fee = shipping?.fee ?? null

  // Báo giá GHN tự động mỗi khi địa chỉ đầy đủ thay đổi
  useEffect(() => {
    if (!session || session.status !== 'ready' || shippingId !== 'ghn' || !ghnReady) return
    if (quote?.key === aKey) return
    let alive = true
    const t = setTimeout(() => {
      setQuoting(true)
      getGhnQuote(session.id, address)
        .then((option) => alive && setQuote({ key: aKey, option }))
        .catch((e) => alive && setError(getErrorMessage(e)))
        .finally(() => alive && setQuoting(false))
    }, 400)
    return () => { alive = false; clearTimeout(t) }
    // address được suy ra từ aKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id, session?.status, shippingId, ghnReady, aKey])

  const total = session && fee != null ? checkoutTotal(session, fee) : null
  const walletShort = method === 'wallet' && total != null && total > (options?.walletBalance ?? 0)
  const canPay = !!session && session.status === 'ready' && !holdLeft?.done && !overdue && accepted && ghnReady && fee != null && total != null && total >= 0 && !walletShort && !busy

  async function pay() {
    if (!canPay || lock.current || !session || total == null) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const next = await submitPayment(session.id, { address, shippingId, method, expectedTotal: total, accepted })
      if (next.status === 'pending' && next.paymentUrl) { window.location.assign(next.paymentUrl); return }
      notifyWalletChanged()
      navigate('/buyer/payment')
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  const restart = async () => {
    if (!lot) return
    setBusy(true)
    setError('')
    try { setQuote(null); setAccepted(false); await start(lot.auction.product_id) } catch (e) { setError(getErrorMessage(e)) } finally { setBusy(false) }
  }

  if (loading) return <div className="h-96 rounded-luna bg-luna-mid/50 motion-safe:animate-pulse" aria-busy="true" />
  if (!lot) {
    return (
      <EmptyBlock icon="cloud_off" title="Chưa tải được thông tin thanh toán" text={fatal || 'Vui lòng thử lại sau.'}>
        <Link to="/buyer/history" className={btnPrimary}>Về lịch sử đặt giá</Link>
      </EmptyBlock>
    )
  }

  const header = (
    <>
      <PageHeader
        trail={['Tài khoản người mua', 'Lịch sử đặt giá', 'Thanh toán']}
        title="Thanh toán phiên đấu giá"
        text="Thanh toán phần còn lại sau khi cấn trừ tiền cọc, trong vòng 24 giờ kể từ lúc phiên kết thúc."
      />
      <LotRibbon lot={lot} due={due} dueLeft={dueLeft} />
    </>
  )

  if (!lot.won) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyBlock icon="gavel" title={lot.auction.status === 'ACTIVE' ? 'Phiên chưa kết thúc' : 'Bạn không phải người thắng phiên này'} text="Chỉ người thắng phiên mới thanh toán được, sau khi phiên kết thúc.">
          <Link to={`/auction/${encodeURIComponent(auctionId)}`} className={btnPrimary}>Về phòng đấu giá</Link>
        </EmptyBlock>
      </div>
    )
  }

  if (overdue && session?.status !== 'pending') {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <section className="overflow-hidden rounded-luna border border-luna-alert/40 bg-luna-alert-deep/30">
          <div className="flex flex-col justify-between gap-4 border-b border-luna-alert/30 p-6 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <span className="grid size-14 place-items-center rounded-full bg-luna-alert/15 text-luna-alert"><Icon name="cancel" className="text-3xl" /></span>
              <div>
                <Pill tone="alert">Giao dịch không hoàn tất</Pill>
                <h2 className="mt-2 text-xl font-semibold text-luna-ink">Quá hạn thanh toán</h2>
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-4 p-6 text-sm leading-relaxed text-luna-mist">
            <p>Đã quá {PAY_HOURS} giờ kể từ khi phiên kết thúc. Theo quy định, tiền cọc của phiên bị giữ lại và tài khoản bị trừ điểm uy tín.</p>
            <div className="flex flex-wrap gap-2">
              <Link to="/buyer/auctions" className={btnGhost}><Icon name="arrow_back" className="text-base" />Quay lại danh sách đấu giá</Link>
              <Link to="/huong-dan" className={btnGhost}><Icon name="support_agent" className="text-base" />Xem hướng dẫn / hỗ trợ</Link>
            </div>
          </div>
        </section>
      </div>
    )
  }

  if (!session) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyBlock icon="error" title="Chưa tạo được phiên thanh toán" text={fatal || error || 'Lô này có thể đã được thanh toán hoặc không còn khả dụng.'}>
          <button type="button" onClick={() => void restart()} disabled={busy} className={btnPrimary}>Thử lại</button>
          <Link to="/buyer/history" className={btnGhost}>Về lịch sử đặt giá</Link>
        </EmptyBlock>
      </div>
    )
  }

  const holdExpired = !!holdLeft?.done
  return (
    <div className="flex flex-col gap-6 pb-24 lg:pb-0">
      {header}
      {error && <Banner tone="alert" icon="error">{error}</Banner>}
      {holdExpired && (
        <Banner tone="warn" icon="timer_off" title="Phiên thanh toán đã hết thời gian giữ" action={<button type="button" onClick={() => void restart()} disabled={busy} className={btnGhost}>Tạo lại phiên thanh toán</button>}>
          Mỗi phiên thanh toán chỉ giữ giá trong ít phút. Bạn vẫn còn hạn {PAY_HOURS} giờ để thanh toán lô này.
        </Banner>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-8">
          {/* 1. Địa chỉ */}
          <Step icon="local_shipping" title="1. Địa chỉ nhận hàng (GHN)" sub="Lô được đóng gói niêm phong và giao qua GHN tới địa chỉ này.">
            <fieldset className="flex flex-col gap-3">
              <legend className="sr-only">Chọn địa chỉ nhận hàng</legend>
              {book.map((b) => (
                <Choice key={b.address_id} name="addr" checked={addrChoice === b.address_id} onChange={() => { setAddrChoice(b.address_id); setAccepted(false) }}>
                  <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-luna-ink">
                    {b.receiver_name}<span className="text-luna-mist">|</span><span className="luna-num font-normal text-luna-mist">{b.receiver_phone}</span>
                    {b.is_default && <span className="rounded-full bg-luna-cyan/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-luna-cyan">Mặc định</span>}
                  </span>
                  <span className="mt-1 block text-sm text-luna-mist">{[b.street_detail, b.ward, b.district, b.province].filter(Boolean).join(', ')}</span>
                  {(!b.district || !b.ward) && <span className="mt-1 block text-xs text-amber-200">Thiếu quận/phường, hãy cập nhật trong Hồ sơ để tính phí GHN.</span>}
                </Choice>
              ))}
              <Choice name="addr" checked={addrChoice === 'new'} onChange={() => { setAddrChoice('new'); setAccepted(false) }}>
                <span className="text-sm font-semibold text-luna-ink">Giao tới địa chỉ khác…</span>
                <span className="mt-1 block text-xs text-luna-mist">Nhập địa chỉ theo danh sách GHN.</span>
              </Choice>
            </fieldset>
            {addrChoice === 'new' && (
              <div className="mt-4 grid gap-4 rounded-luna-sm border border-luna-line bg-luna-deep/50 p-4 sm:grid-cols-2">
                <label><span className={labelCls}>Họ và tên người nhận *</span><input className={inputCls} value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} autoComplete="name" /></label>
                <label><span className={labelCls}>Số điện thoại *</span><input className={inputCls} type="tel" value={custom.phone} onChange={(e) => setCustom({ ...custom, phone: e.target.value })} autoComplete="tel" /></label>
                <GhnAddressFields
                  hint={false}
                  labelClass={`${labelCls} !mb-0 flex-col !items-stretch`}
                  selectClass={`${inputCls} mt-1.5 cursor-pointer normal-case tracking-normal`}
                  address={custom}
                  onChange={(next) => setCustom(next)}
                />
                <label className="sm:col-span-2"><span className={labelCls}>Số nhà, tên đường *</span><input className={inputCls} value={custom.street} onChange={(e) => setCustom({ ...custom, street: e.target.value })} autoComplete="street-address" /></label>
              </div>
            )}
            <p className="mt-4 flex items-start gap-2 rounded-luna-sm border border-luna-line bg-luna-deep/50 p-3 text-xs leading-relaxed text-luna-mist">
              <Icon name="lock" className="shrink-0 text-base text-luna-cyan" />
              <span>Bạn được đồng kiểm niêm phong khi nhận hàng. Muốn lưu địa chỉ mới, hãy thêm trong <Link to="/buyer/profile" className="text-luna-cyan hover:underline">Hồ sơ & địa chỉ</Link>.</span>
            </p>
            {shippingOptions.length > 1 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {shippingOptions.map((o) => (
                  <button key={o.id} type="button" onClick={() => { setShippingId(o.id); setAccepted(false) }} aria-pressed={shippingId === o.id} className={`rounded-full border px-4 py-1.5 text-xs font-semibold ${shippingId === o.id ? 'border-luna-cyan bg-luna-cyan/10 text-luna-cyan' : 'border-luna-line text-luna-mist'}`}>{o.name}</button>
                ))}
              </div>
            )}
            <p className="mt-3 text-sm text-luna-mist">
              Phí giao hàng:{' '}
              <strong className="luna-num text-luna-ink">
                {!ghnReady ? 'Chọn địa chỉ đầy đủ để tính phí' : quoting ? 'Đang tính phí GHN…' : fee != null ? money(fee) : '—'}
              </strong>
              {shipping?.days && <span className="text-xs"> · {shipping.days}</span>}
            </p>
          </Step>

          {/* 2. Phương thức */}
          <Step icon="account_balance_wallet" title="2. Phương thức thanh toán" sub="Thanh toán trực tuyến để xác nhận quyền sở hữu lô.">
            <fieldset className="flex flex-col gap-3">
              <legend className="sr-only">Chọn phương thức thanh toán</legend>
              {(options?.methods ?? []).filter((m) => m.enabled).map((m) => (
                <Choice key={m.id} name="method" checked={method === m.id} onChange={() => { setMethod(m.id); setAccepted(false) }}>
                  <span className="flex items-center gap-2 text-sm font-semibold text-luna-ink">
                    <Icon name={m.id === 'wallet' ? 'account_balance_wallet' : 'qr_code_scanner'} className="text-lg text-luna-cyan" />
                    {m.id === 'wallet' ? 'Ví Luna Cyana' : m.id === 'vnpay' ? 'Cổng VNPAY (QR & thẻ)' : m.id}
                    {m.id === 'vnpay' && <span className="rounded-full bg-luna-cyan/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-luna-cyan">Khuyên dùng</span>}
                  </span>
                  <span className="mt-1 block text-xs text-luna-mist">
                    {m.id === 'wallet' ? <>Số dư khả dụng: <span className="luna-num text-luna-ink">{money(options?.walletBalance ?? 0)}</span></> : 'Quét QR bằng ứng dụng ngân hàng hoặc dùng thẻ ATM / quốc tế.'}
                  </span>
                </Choice>
              ))}
              {(options?.methods ?? []).every((m) => !m.enabled) && <p className="text-sm text-amber-200">Chưa có phương thức thanh toán nào khả dụng. Vui lòng liên hệ hỗ trợ.</p>}
            </fieldset>
            {walletShort && (
              <p className="mt-3 text-xs text-luna-alert">Số dư ví không đủ. <Link to={`/buyer/wallet?nap=${Math.ceil(((total ?? 0) - (options?.walletBalance ?? 0)) / 10_000) * 10_000}`} className="font-semibold underline">Nạp thêm tiền</Link> hoặc chọn VNPAY.</p>
            )}
          </Step>

          {/* 3. Xác nhận */}
          <section className="flex flex-col gap-4 rounded-luna border border-luna-cyan/30 bg-luna-mid/60 p-5 sm:p-6">
            <label className="flex cursor-pointer items-start gap-3 text-sm text-luna-mist">
              <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-luna-cyan" />
              Tôi đã kiểm tra địa chỉ nhận hàng, lô đấu giá và tổng số tiền thanh toán.
            </label>
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-luna-mist">Tổng cần thanh toán</p>
                <p className="luna-num text-3xl font-bold text-luna-cyan">{total != null ? money(total) : '—'}</p>
              </div>
              <button type="button" onClick={() => void pay()} disabled={!canPay} className={`${btnPrimary} !px-8 !py-3.5 !text-sm`}>
                {busy ? <Icon name="progress_activity" className="animate-spin text-lg" /> : <Icon name="lock" className="text-lg" />}
                {busy ? (method === 'vnpay' ? 'Đang chuyển tới VNPAY…' : 'Đang thanh toán…') : `Thanh toán ${total != null ? money(total) : ''}`}
              </button>
            </div>
            <p className="text-xs text-luna-mist">
              {method === 'vnpay' ? 'Bạn sẽ được chuyển sang VNPAY. Kết quả được xác nhận bởi máy chủ, không phải trang trả về.' : 'Số tiền được trừ trực tiếp từ ví Luna Cyana của bạn.'}
              {holdLeft && !holdLeft.done && <> Giá được giữ thêm <span className="luna-num text-luna-ink">{pad2(holdLeft.m)}:{pad2(holdLeft.s)}</span>.</>}
            </p>
          </section>
        </div>

        {/* Cột phải */}
        <aside className="flex flex-col gap-5 lg:sticky lg:top-24 lg:col-span-4">
          <section className="rounded-luna border border-luna-line bg-luna-mid/50 p-5 shadow-[0_12px_32px_-8px_rgb(2_10_16/0.65)]">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-luna-ink">Chi tiết thanh toán</h2>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-luna-mist">VND</span>
            </div>
            <Ledger
              rows={[
                { label: 'Giá gõ búa (giá chốt)', value: money(session.subtotal) },
                ...(session.discount > 0 ? [{ label: `Giảm giá${session.voucher ? ` (${session.voucher})` : ''}`, value: `− ${money(session.discount)}`, tone: 'text-emerald-300' }] : []),
                { label: 'Tiền cọc đã khoá (cấn trừ)', value: `− ${money(session.depositCredit)}`, tone: 'text-emerald-300' },
                { label: 'Thuế VAT', value: money(session.tax) },
                { label: 'Phí giao hàng GHN', value: fee != null ? money(fee) : 'Chờ báo giá' },
                { label: 'Còn phải thanh toán', value: total != null ? money(total) : '—', tone: 'text-luna-cyan', strong: true },
              ]}
            />
          </section>
          <section className="rounded-luna border border-luna-alert/40 bg-luna-alert-deep/30 p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-luna-alert"><Icon name="warning" className="text-lg" />Quy định quá hạn</h3>
            <p className="mt-2 text-sm leading-relaxed text-luna-mist">
              <strong className="text-luna-ink">Quá {PAY_HOURS} giờ không thanh toán:</strong> tiền cọc <strong className="luna-num text-luna-ink">{money(session.depositCredit)}</strong> bị giữ lại và tài khoản bị trừ điểm uy tín. Lô không chuyển cho người khác.
            </p>
          </section>
        </aside>
      </div>

      {/* Thanh thanh toán dính đáy (mobile) */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-luna-line bg-luna-low/95 px-4 py-3 backdrop-blur lg:hidden">
        <div>
          <p className="text-[11px] text-luna-mist">Còn phải thanh toán</p>
          <p className="luna-num text-lg font-bold text-luna-cyan">{total != null ? money(total) : '—'}</p>
        </div>
        <button type="button" onClick={() => void pay()} disabled={!canPay} className={btnPrimary}>Thanh toán<Icon name="arrow_forward" className="text-base" /></button>
      </div>
    </div>
  )
}

function LotRibbon({ lot, due, dueLeft }: { lot: Lot; due?: string; dueLeft: ReturnType<typeof useCountdown> }) {
  return (
    <section className="relative flex flex-col gap-5 overflow-hidden rounded-luna border border-luna-line bg-gradient-to-br from-luna-mid/80 via-luna-low to-luna-deep p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
      <div className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-luna-cyan/10 blur-3xl" aria-hidden="true" />
      <div className="relative flex min-w-0 items-center gap-4">
        <div className="relative size-24 shrink-0 overflow-hidden rounded-luna-sm bg-luna-high">
          <FallbackImg src={lot.image} categoryName={lot.category} alt="" />
          {lot.won && <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-emerald-400/90 py-0.5 text-[10px] font-bold text-luna-deep"><Icon name="emoji_events" className="text-xs" />Chiến thắng</span>}
        </div>
        <div className="min-w-0">
          <p className="luna-num text-xs text-luna-mist">Lô #{lot.auction.lot_number ?? lot.auction.auction_id}{lot.auction.auction_name ? ` • ${lot.auction.auction_name}` : ''}</p>
          <h2 className="mt-1 line-clamp-2 text-lg font-semibold text-luna-ink sm:text-xl">{lot.name}</h2>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-luna-mist">
            <span className="flex items-center gap-1"><Icon name="gavel" className="text-sm" />Kết thúc: <strong className="text-luna-ink">{relativeDay(lot.auction.end_time, true)}</strong></span>
            {lot.won && <span className="flex items-center gap-1"><Icon name="badge" className="text-sm" />Giá thắng: <strong className="luna-num text-luna-ink">{money(lot.winningBid)}</strong></span>}
          </div>
        </div>
      </div>
      {lot.won && due && (
        <div className={`relative shrink-0 rounded-luna-sm border px-5 py-4 ${dueLeft?.done ? 'border-luna-alert/50 bg-luna-alert-deep/50' : 'border-amber-300/40 bg-amber-950/40'}`}>
          <p className={`text-[11px] font-semibold uppercase tracking-wider ${dueLeft?.done ? 'text-luna-alert' : 'text-amber-200'}`}>Hạn thanh toán còn</p>
          <p className="luna-num mt-1 flex items-center gap-2 text-3xl font-bold text-luna-ink">
            <Icon name="hourglass_top" className="text-2xl text-amber-200" />
            {dueLeft ? (dueLeft.done ? 'Đã quá hạn' : `${pad2(dueLeft.h)}:${pad2(dueLeft.m)}:${pad2(dueLeft.s)}`) : '—'}
          </p>
          <p className="mt-1 text-[11px] text-luna-mist">Hạn chót: {relativeDay(due, true)} ({PAY_HOURS}h sau khi chốt)</p>
        </div>
      )}
    </section>
  )
}

function Step({ icon, title, sub, children }: { icon: string; title: string; sub: string; children: ReactNode }) {
  return (
    <section className="rounded-luna border border-luna-line bg-luna-mid/50 p-5 shadow-[0_12px_32px_-8px_rgb(2_10_16/0.65)] sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-luna-cyan/15 text-luna-cyan"><Icon name={icon} className="text-xl" /></span>
        <div>
          <h2 className="text-lg font-semibold text-luna-ink">{title}</h2>
          <p className="mt-0.5 text-sm text-luna-mist">{sub}</p>
        </div>
      </div>
      {children}
    </section>
  )
}

function Choice({ name, checked, onChange, children }: { name: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 rounded-luna-sm border p-4 transition-colors ${checked ? 'border-luna-cyan bg-luna-cyan/5' : 'border-luna-line hover:border-luna-cyan/40'}`}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-1 size-4 shrink-0 accent-luna-cyan" />
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  )
}
