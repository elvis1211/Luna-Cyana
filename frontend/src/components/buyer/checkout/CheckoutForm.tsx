import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { notifyWalletChanged } from '../buyerShell'
import { Banner } from '../BuyerUi'
import { btnGhost, btnPrimary, inputCls, labelCls } from '../buyerStyles'
import { addressKey, checkoutTotal } from './checkoutFlow'
import { Ledger } from '../room/RoomDialogs'
import { money } from '../../guest/lunaFormat'
import { GhnAddressFields } from '../../payment/GhnAddressFields'
import { Icon } from '../../common/Icon'
import { useCountdown } from '../../../hooks/useCountdown'
import { addressService } from '../../../services/addressService'
import { getErrorMessage } from '../../../services/apiError'
import { getGhnQuote, getPaymentOptions, submitPayment } from '../../../services/paymentService'
import { isValidAddress, savedToDelivery } from '../../../utils/address'
import { pad2 } from '../../../utils/format'
import type { SavedAddress } from '../../../types/address'
import type { CheckoutSession, DeliveryAddress, PaymentMethod, PaymentOptions, ShippingOption } from '../../../types/payment'

const PAY_HOURS = 24
const EMPTY: DeliveryAddress = { name: '', phone: '', street: '', city: '', district: '', ward: '' }

/**
 * Form thanh toán dùng chung cho 1 lô (/auction/:id/pay) và nhiều lô (Giỏ lô đấu giá):
 * địa chỉ GHN → phương thức (ví / VNPAY) → xác nhận, cột phải là chi tiết tiền.
 * Cha nên đặt key={session.id} để form tự làm mới khi tạo lại phiên thanh toán.
 */
export function CheckoutForm({ session, blocked = false, onRestart, summaryTop, subtotalLabel = 'Giá gõ búa (giá chốt)' }: {
  session: CheckoutSession
  /** Đã quá hạn 24h: khoá nút thanh toán */
  blocked?: boolean
  /** Tạo lại phiên thanh toán khi hết thời gian giữ giá */
  onRestart: () => Promise<void>
  /** Nội dung thêm ở đầu cột phải (vd. danh sách lô) */
  summaryTop?: ReactNode
  subtotalLabel?: string
}) {
  const navigate = useNavigate()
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
  const lock = useRef(false)

  useEffect(() => {
    let alive = true
    Promise.all([getPaymentOptions(), addressService.listAddresses().catch(() => [] as SavedAddress[])])
      .then(([opts, rows]) => {
        if (!alive) return
        setOptions(opts)
        setBook(rows)
        const def = rows.find((r) => r.is_default) ?? rows[0]
        setAddrChoice(def ? def.address_id : 'new')
        const enabled = opts.methods.filter((m) => m.enabled).map((m) => m.id)
        setMethod(enabled.includes('vnpay') ? 'vnpay' : (enabled[0] ?? 'vnpay'))
        setShippingId(opts.shippingOptions.find((o) => o.enabled !== false)?.id ?? '')
      })
      .catch((e) => alive && setError(getErrorMessage(e)))
    return () => { alive = false }
  }, [])

  const holdLeft = useCountdown(session.status === 'ready' ? session.expiresAt : undefined)

  const address: DeliveryAddress = addrChoice && addrChoice !== 'new' ? savedToDelivery(book.find((b) => b.address_id === addrChoice) ?? book[0]) : custom
  const aKey = addressKey(address)
  const ghnReady = isValidAddress(address) && !!address.district?.trim() && !!address.ward?.trim()
  const shippingOptions = options?.shippingOptions.filter((o) => o.enabled !== false) ?? []
  const baseShipping = shippingOptions.find((o) => o.id === shippingId)
  const shipping = shippingId === 'ghn' ? (quote?.key === aKey ? quote.option : null) : baseShipping ?? null
  const fee = shipping?.fee ?? null

  // Báo giá GHN tự động mỗi khi địa chỉ đầy đủ thay đổi
  useEffect(() => {
    if (session.status !== 'ready' || shippingId !== 'ghn' || !ghnReady) return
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
  }, [session.id, session.status, shippingId, ghnReady, aKey])

  const total = fee != null ? checkoutTotal(session, fee) : null
  const walletShort = method === 'wallet' && total != null && total > (options?.walletBalance ?? 0)
  const holdExpired = !!holdLeft?.done
  const canPay = session.status === 'ready' && !holdExpired && !blocked && accepted && ghnReady && fee != null && total != null && total >= 0 && !walletShort && !busy

  async function pay() {
    if (!canPay || lock.current || total == null) return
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

  async function restart() {
    setBusy(true)
    setError('')
    try { await onRestart() } catch (e) { setError(getErrorMessage(e)) } finally { setBusy(false) }
  }

  const lots = session.items.length
  return (
    <div className="flex flex-col gap-6 pb-24 lg:pb-0">
      {error && <Banner tone="alert" icon="error">{error}</Banner>}
      {holdExpired && (
        <Banner tone="warn" icon="timer_off" title="Phiên thanh toán đã hết thời gian giữ" action={<button type="button" onClick={() => void restart()} disabled={busy} className={btnGhost}>Tạo lại phiên thanh toán</button>}>
          Mỗi phiên thanh toán chỉ giữ giá trong ít phút. Hạn thanh toán của lô ({PAY_HOURS} giờ kể từ khi bắt đầu tính giờ) vẫn giữ nguyên.
        </Banner>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-8">
          {/* 1. Địa chỉ */}
          <Step icon="local_shipping" title="1. Địa chỉ nhận hàng (GHN)" sub={lots > 1 ? `${lots} lô được đóng gói niêm phong và giao qua GHN tới địa chỉ này.` : 'Lô được đóng gói niêm phong và giao qua GHN tới địa chỉ này.'}>
            <fieldset className="flex flex-col gap-3">
              <legend className="sr-only">Chọn địa chỉ nhận hàng</legend>
              {book.map((b) => (
                <Choice key={b.address_id} name="addr" checked={addrChoice === b.address_id} onChange={() => { setAddrChoice(b.address_id); setAccepted(false) }}>
                  <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-luna-text">
                    {b.receiver_name}<span className="text-luna-body">|</span><span className="luna-num font-normal text-luna-body">{b.receiver_phone}</span>
                    {b.is_default && <span className="rounded-full bg-luna-primary/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-luna-primary">Mặc định</span>}
                  </span>
                  <span className="mt-1 block text-sm text-luna-body">{[b.street_detail, b.ward, b.district, b.province].filter(Boolean).join(', ')}</span>
                  {(!b.district || !b.ward) && <span className="mt-1 block text-xs text-luna-primary-soft">Thiếu quận/phường, hãy cập nhật trong Sổ địa chỉ để tính phí GHN.</span>}
                </Choice>
              ))}
              <Choice name="addr" checked={addrChoice === 'new'} onChange={() => { setAddrChoice('new'); setAccepted(false) }}>
                <span className="text-sm font-semibold text-luna-text">Giao tới địa chỉ khác…</span>
                <span className="mt-1 block text-xs text-luna-body">Nhập địa chỉ theo danh sách GHN.</span>
              </Choice>
            </fieldset>
            {addrChoice === 'new' && (
              <div className="mt-4 grid gap-4 rounded-luna-sm border border-luna-line bg-luna-surface/50 p-4 sm:grid-cols-2">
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
            <p className="mt-4 flex items-start gap-2 rounded-luna-sm border border-luna-line bg-luna-surface/50 p-3 text-xs leading-relaxed text-luna-body">
              <Icon name="lock" className="shrink-0 text-base text-luna-primary" />
              <span>Bạn được đồng kiểm niêm phong khi nhận hàng. Muốn lưu địa chỉ mới, hãy thêm trong <Link to="/buyer/addresses" className="text-luna-primary hover:underline">Sổ địa chỉ</Link>.</span>
            </p>
            {shippingOptions.length > 1 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {shippingOptions.map((o) => (
                  <button key={o.id} type="button" onClick={() => { setShippingId(o.id); setAccepted(false) }} aria-pressed={shippingId === o.id} className={`rounded-full border px-4 py-1.5 text-xs font-semibold ${shippingId === o.id ? 'border-luna-primary bg-luna-primary/10 text-luna-primary' : 'border-luna-line text-luna-body'}`}>{o.name}</button>
                ))}
              </div>
            )}
            <p className="mt-3 text-sm text-luna-body">
              Phí giao hàng:{' '}
              <strong className="luna-num text-luna-text">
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
                  <span className="flex items-center gap-2 text-sm font-semibold text-luna-text">
                    <Icon name={m.id === 'wallet' ? 'account_balance_wallet' : 'qr_code_scanner'} className="text-lg text-luna-primary" />
                    {m.id === 'wallet' ? 'Ví Luna Cyana' : m.id === 'vnpay' ? 'Cổng VNPAY (QR & thẻ)' : m.id}
                    {m.id === 'vnpay' && <span className="rounded-full bg-luna-primary/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-luna-primary">Khuyên dùng</span>}
                  </span>
                  <span className="mt-1 block text-xs text-luna-body">
                    {m.id === 'wallet' ? <>Số dư khả dụng: <span className="luna-num text-luna-text">{money(options?.walletBalance ?? 0)}</span></> : 'Quét QR bằng ứng dụng ngân hàng hoặc dùng thẻ ATM / quốc tế.'}
                  </span>
                </Choice>
              ))}
              {options && options.methods.every((m) => !m.enabled) && <p className="text-sm text-luna-primary-soft">Chưa có phương thức thanh toán nào khả dụng. Vui lòng liên hệ hỗ trợ.</p>}
            </fieldset>
            {walletShort && (
              <p className="mt-3 text-xs text-luna-danger">Số dư ví không đủ. <Link to={`/buyer/wallet?nap=${Math.ceil(((total ?? 0) - (options?.walletBalance ?? 0)) / 10_000) * 10_000}`} className="font-semibold underline">Nạp thêm tiền</Link> hoặc chọn VNPAY.</p>
            )}
          </Step>

          {/* 3. Xác nhận */}
          <section className="flex flex-col gap-4 rounded-luna border border-luna-primary/30 bg-luna-elevated/60 p-5 sm:p-6">
            <label className="flex cursor-pointer items-start gap-3 text-sm text-luna-body">
              <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-luna-primary" />
              Tôi đã kiểm tra địa chỉ nhận hàng, {lots > 1 ? `${lots} lô đấu giá` : 'lô đấu giá'} và tổng số tiền thanh toán.
            </label>
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-luna-body">Tổng cần thanh toán</p>
                <p className="luna-num text-3xl font-bold text-luna-primary">{total != null ? money(total) : '—'}</p>
              </div>
              <button type="button" onClick={() => void pay()} disabled={!canPay} className={`${btnPrimary} !px-8 !py-3.5 !text-sm`}>
                {busy ? <Icon name="progress_activity" className="animate-spin text-lg" /> : <Icon name="lock" className="text-lg" />}
                {busy ? (method === 'vnpay' ? 'Đang chuyển tới VNPAY…' : 'Đang thanh toán…') : `Thanh toán ${total != null ? money(total) : ''}`}
              </button>
            </div>
            <p className="text-xs text-luna-body">
              {method === 'vnpay' ? 'Bạn sẽ được chuyển sang VNPAY. Kết quả được xác nhận bởi máy chủ, không phải trang trả về.' : 'Số tiền được trừ trực tiếp từ ví Luna Cyana của bạn.'}
              {holdLeft && !holdLeft.done && <> Giá được giữ thêm <span className="luna-num text-luna-text">{pad2(holdLeft.m)}:{pad2(holdLeft.s)}</span>.</>}
            </p>
          </section>
        </div>

        {/* Cột phải */}
        <aside className="flex flex-col gap-5 lg:sticky lg:top-24 lg:col-span-4">
          {summaryTop}
          <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)]">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-luna-text">Chi tiết thanh toán</h2>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-luna-body">VND</span>
            </div>
            <Ledger
              rows={[
                { label: subtotalLabel, value: money(session.subtotal) },
                ...(session.discount > 0 ? [{ label: `Giảm giá${session.voucher ? ` (${session.voucher})` : ''}`, value: `− ${money(session.discount)}`, tone: 'text-luna-success' }] : []),
                { label: 'Tiền cọc đã khoá (cấn trừ)', value: `− ${money(session.depositCredit)}`, tone: 'text-luna-success' },
                { label: 'Thuế VAT', value: money(session.tax) },
                { label: 'Phí giao hàng GHN', value: fee != null ? money(fee) : 'Chờ báo giá' },
                { label: 'Còn phải thanh toán', value: total != null ? money(total) : '—', tone: 'text-luna-primary', strong: true },
              ]}
            />
          </section>
          <section className="rounded-luna border border-luna-danger/40 bg-luna-danger-fill/30 p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-luna-danger"><Icon name="warning" className="text-lg" />Quy định quá hạn</h3>
            <p className="mt-2 text-sm leading-relaxed text-luna-body">
              <strong className="text-luna-text">Quá {PAY_HOURS} giờ không thanh toán:</strong> tiền cọc <strong className="luna-num text-luna-text">{money(session.depositCredit)}</strong> bị giữ lại và tài khoản bị trừ điểm uy tín. Lô không chuyển cho người khác.
            </p>
          </section>
        </aside>
      </div>

      {/* Thanh thanh toán dính đáy (mobile) */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-luna-line bg-luna-card/95 px-4 py-3 backdrop-blur lg:hidden">
        <div>
          <p className="text-[11px] text-luna-body">Còn phải thanh toán</p>
          <p className="luna-num text-lg font-bold text-luna-primary">{total != null ? money(total) : '—'}</p>
        </div>
        <button type="button" onClick={() => void pay()} disabled={!canPay} className={btnPrimary}>Thanh toán<Icon name="arrow_forward" className="text-base" /></button>
      </div>
    </div>
  )
}

function Step({ icon, title, sub, children }: { icon: string; title: string; sub: string; children: ReactNode }) {
  return (
    <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)] sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-luna-primary/15 text-luna-primary"><Icon name={icon} className="text-xl" /></span>
        <div>
          <h2 className="text-lg font-semibold text-luna-text">{title}</h2>
          <p className="mt-0.5 text-sm text-luna-body">{sub}</p>
        </div>
      </div>
      {children}
    </section>
  )
}

function Choice({ name, checked, onChange, children }: { name: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 rounded-luna-sm border p-4 transition-colors ${checked ? 'border-luna-primary bg-luna-primary/5' : 'border-luna-line hover:border-luna-primary/40'}`}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-1 size-4 shrink-0 accent-luna-primary" />
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  )
}
