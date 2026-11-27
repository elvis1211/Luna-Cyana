import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { notifyWalletChanged } from '../../components/buyer/buyerShell'
import { Pill } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary } from '../../components/buyer/buyerStyles'
import { addressLine } from '../../components/buyer/checkout/checkoutFlow'
import { Ledger } from '../../components/buyer/room/RoomDialogs'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { Icon } from '../../components/common/Icon'
import { useCountdown } from '../../hooks/useCountdown'
import { useAuth } from '../../state/authStore'
import { getErrorMessage } from '../../services/apiError'
import { getCheckoutStatus, getSession, getShipment } from '../../services/paymentService'
import { pad2 } from '../../utils/format'
import type { CheckoutSession } from '../../types/payment'

type Shipment = { status: string; tracking_number: string | null; last_error: string | null; warehouse_name: string | null }

const METHOD_LABEL: Record<string, string> = { vnpay: 'VNPAY', wallet: 'Ví Luna Cyana', card: 'Thẻ', paypal: 'PayPal' }
const fullTime = (iso?: string) => (iso ? new Date(iso).toLocaleString('vi-VN') : '—')

/**
 * Trạng thái thanh toán (Thanh_toán_VNPAY_buyer.html + Đặt_hàng_complete_buyer.html), đọc checkout hiện tại:
 * pending → chờ VNPAY (giữ hàng tới expiresAt, tự kiểm tra lại); paid → đơn đã ghi nhận + vận đơn GHN; failed → thử lại.
 * Đặt VNPAY_RETURN_URL của backend trỏ về trang này (/buyer/payment).
 */
export function BuyerCheckoutStatusPage() {
  return (
    <BuyerLayout title="Trạng thái thanh toán">
      <Status />
    </BuyerLayout>
  )
}

function Status() {
  const [session, setSession] = useState<CheckoutSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const [shipments, setShipments] = useState<Shipment[]>([])

  useEffect(() => {
    let alive = true
    getSession()
      .then((s) => alive && setSession(s))
      .catch((e) => alive && setError(getErrorMessage(e)))
      .finally(() => alive && setLoading(false))
    // Bỏ tham số vnp_* trên URL sau khi VNPAY chuyển về (xác nhận do máy chủ làm qua IPN / tra cứu)
    const url = new URL(window.location.href)
    if ([...url.searchParams.keys()].some((k) => k.startsWith('vnp_'))) window.history.replaceState({}, '', url.pathname)
    return () => { alive = false }
  }, [])

  // Đang chờ VNPAY: hỏi lại trạng thái mỗi 5 giây và khi quay lại tab
  useEffect(() => {
    if (session?.status !== 'pending') return
    let alive = true
    const refresh = () => {
      getCheckoutStatus(session.id)
        .then((next) => {
          if (!alive) return
          setSession(next)
          if (next.status === 'paid') notifyWalletChanged()
        })
        .catch(() => undefined)
    }
    const id = setInterval(refresh, 5000)
    window.addEventListener('focus', refresh)
    return () => { alive = false; clearInterval(id); window.removeEventListener('focus', refresh) }
  }, [session?.id, session?.status])

  // Đã thanh toán: lấy vận đơn GHN (tạo bất đồng bộ nên hỏi lại định kỳ)
  useEffect(() => {
    if (session?.status !== 'paid') return
    let alive = true
    const load = () => getShipment(session.id).then((rows) => alive && setShipments(rows)).catch(() => undefined)
    load()
    const id = setInterval(load, 15000)
    return () => { alive = false; clearInterval(id) }
  }, [session?.id, session?.status])

  const recheck = async () => {
    if (!session) return
    setChecking(true)
    try { setSession(await getCheckoutStatus(session.id)) } catch (e) { setError(getErrorMessage(e)) } finally { setChecking(false) }
  }

  if (loading) return <div className="h-96 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />
  if (!session) {
    return (
      <EmptyBlock icon="receipt_long" title="Không có giao dịch nào đang xử lý" text={error || 'Các phiên đã thắng được thanh toán từ trang Lịch sử đặt giá.'}>
        <Link to="/buyer/orders" className={btnPrimary}>Xem đơn mua</Link>
      </EmptyBlock>
    )
  }
  if (session.status === 'paid') return <Complete session={session} shipments={shipments} />
  if (session.status === 'pending') return <Pending session={session} checking={checking} onRecheck={() => void recheck()} />
  if (session.status === 'failed') {
    return (
      <Variant tone="alert" icon="error" tag="Lỗi giao dịch" title="Thanh toán chưa thành công" text="Giao dịch không hoàn tất. Số dư không bị trừ. Bạn có thể bắt đầu lại từ phiên đã thắng nếu vẫn còn hạn thanh toán.">
        <Link to="/buyer/orders?trang-thai=AWAITING" className={btnPrimary}><Icon name="replay" className="text-base" />Thử lại thanh toán</Link>
      </Variant>
    )
  }
  return (
    <Variant tone="cyan" icon="pending_actions" tag="Chưa thanh toán" title="Phiên thanh toán đang mở" text="Bạn có một phiên thanh toán chưa hoàn tất. Hãy quay lại phiên đã thắng để chọn địa chỉ và phương thức thanh toán.">
      <Link to="/buyer/orders?trang-thai=AWAITING" className={btnPrimary}>Tiếp tục thanh toán</Link>
    </Variant>
  )
}

/** Chờ thanh toán VNPAY: đồng hồ giữ hàng tới expiresAt */
function Pending({ session, checking, onRecheck }: { session: CheckoutSession; checking: boolean; onRecheck: () => void }) {
  const left = useCountdown(session.expiresAt)
  const [copied, setCopied] = useState(false)
  const totalMs = Math.max(1, Date.parse(session.expiresAt) - Date.parse(session.createdAt))
  const leftMs = left ? (left.h * 3600 + left.m * 60 + left.s) * 1000 : totalMs
  const pct = Math.max(0, Math.min(100, (leftMs / totalMs) * 100))
  const urgent = !!left && !left.done && leftMs < 2 * 60_000
  const code = session.orderId ?? session.id.slice(0, 8).toUpperCase()

  if (left?.done) {
    return (
      <Variant tone="warn" icon="timer_off" tag="Hết hạn giữ hàng" title="Đã hết thời gian chờ thanh toán" text="Phiên thanh toán VNPAY đã hết hạn. Nếu bạn đã trả tiền, hệ thống sẽ tự cập nhật sau khi VNPAY xác nhận; nếu chưa, hãy bắt đầu lại từ phiên đã thắng.">
        <button type="button" onClick={onRecheck} disabled={checking} className={btnGhost}><Icon name="refresh" className="text-base" />Kiểm tra lại</button>
        <Link to="/buyer/orders?trang-thai=AWAITING" className={btnPrimary}>Về đơn chờ thanh toán</Link>
      </Variant>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <Pill tone="warn" dot>Đơn đã tạo • Đang giữ hàng</Pill>
          <h1 className="mt-3 text-3xl font-semibold text-luna-text sm:text-4xl">Chờ thanh toán <span className="text-luna-primary">VNPAY</span></h1>
          <p className="mt-2 max-w-2xl text-sm text-luna-body">Hoàn tất thanh toán trong thời gian giữ hàng để đơn được xác nhận. Trang tự cập nhật khi VNPAY báo kết quả.</p>
        </div>
        <div className="flex items-center gap-3 rounded-luna-sm border border-luna-line bg-luna-card/80 px-4 py-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">Mã đơn</p>
            <p className="luna-num font-mono text-sm text-luna-text">{code}</p>
          </div>
          <button type="button" onClick={() => { void navigator.clipboard?.writeText(code).then(() => setCopied(true)) }} aria-label="Sao chép mã đơn" className="grid size-8 place-items-center rounded-full text-luna-body hover:bg-luna-elevated hover:text-luna-primary">
            <Icon name={copied ? 'check' : 'content_copy'} className="text-lg" />
          </button>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <section className={`relative overflow-hidden rounded-luna border p-6 sm:p-8 lg:col-span-7 ${urgent ? 'border-luna-danger/50 bg-luna-danger-fill/30' : 'border-luna-primary/30 bg-luna-elevated/60'}`}>
          <div className="pointer-events-none absolute -right-20 -top-20 size-64 rounded-full bg-luna-primary/10 blur-3xl" aria-hidden="true" />
          <div className="relative flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-luna-body"><Icon name="timer" className="text-lg text-luna-primary" />Thời gian giữ hàng còn lại</span>
          </div>
          <p role="timer" className={`luna-num relative mt-4 text-6xl font-bold tracking-tight ${urgent ? 'text-luna-danger' : 'text-luna-text'}`}>
            {left ? `${left.h > 0 ? `${pad2(left.h)}:` : ''}${pad2(left.m)}:${pad2(left.s)}` : '—'}
          </p>
          <div className="relative mt-4 h-1.5 overflow-hidden rounded-full bg-luna-elevated">
            <div className={`h-full rounded-full transition-all ${urgent ? 'bg-luna-danger' : 'bg-luna-primary'}`} style={{ width: `${pct}%` }} />
          </div>
          <p className="relative mt-3 text-xs text-luna-body">Hết thời gian giữ hàng mà chưa thanh toán, phiên thanh toán sẽ tự huỷ.</p>
          {urgent && <p className="relative mt-3 flex items-center gap-1.5 text-xs font-semibold text-luna-danger"><Icon name="warning" className="text-base" />Thời gian giữ hàng sắp hết (dưới 2 phút)</p>}
          <div className="relative mt-6 flex flex-col gap-2 sm:flex-row">
            {session.paymentUrl && <a href={session.paymentUrl} className={`${btnPrimary} !py-3.5 !text-sm sm:flex-1`}><Icon name="lock_open" className="text-lg" />Thanh toán qua VNPAY</a>}
            <button type="button" onClick={onRecheck} disabled={checking} className={`${btnGhost} !py-3.5`}><Icon name="refresh" className={`text-base ${checking ? 'animate-spin' : ''}`} />Kiểm tra lại</button>
          </div>
          <p className="relative mt-4 text-xs text-luna-body">Nếu bạn đã thanh toán, đừng thanh toán lần nữa. Liên hệ hỗ trợ kèm mã đơn nếu trạng thái không đổi.</p>
        </section>

        <aside className="flex flex-col gap-5 lg:col-span-5">
          <Summary session={session} total={session.pendingTotal ?? null} />
          <div className="rounded-luna border border-luna-line bg-luna-card/70 p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-luna-text"><Icon name="qr_code_scanner" className="text-lg text-luna-primary" />Hướng dẫn thanh toán VNPAY</p>
            <ol className="mt-3 flex flex-col gap-2 text-sm text-luna-body">
              {['Bấm "Thanh toán qua VNPAY" để mở cổng thanh toán.', 'Quét mã QR bằng ứng dụng ngân hàng hoặc nhập thẻ.', 'Xác nhận OTP. Trang này tự cập nhật khi có kết quả.'].map((t, i) => (
                <li key={t} className="flex gap-2"><span className="luna-num grid size-5 shrink-0 place-items-center rounded-full bg-luna-primary/15 text-[11px] font-bold text-luna-primary">{i + 1}</span>{t}</li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </div>
  )
}

/** Đặt hàng / thanh toán hoàn tất */
function Complete({ session, shipments }: { session: CheckoutSession; shipments: Shipment[] }) {
  const { user } = useAuth()
  const receipt = session.receipt
  const tracking = shipments.find((s) => s.tracking_number)?.tracking_number ?? null
  const shipError = shipments.find((s) => s.last_error)?.last_error ?? null
  const steps = [
    { icon: 'payments', title: 'Đã thanh toán', text: fullTime(receipt?.paidAt), done: true },
    { icon: 'inventory_2', title: 'Tạo vận đơn GHN', text: tracking ? `Mã vận đơn: ${tracking}` : shipError ? 'Đang xử lý, có thể chậm hơn dự kiến' : 'Đang chuẩn bị đóng gói', done: !!tracking },
    { icon: 'local_shipping', title: 'Đang giao hàng', text: 'GHN vận chuyển tới địa chỉ của bạn', done: false },
    { icon: 'verified_user', title: 'Đã giao & ký nhận', text: 'Đồng kiểm niêm phong khi nhận', done: false },
  ]
  const current = steps.findIndex((s) => !s.done)
  const address = session.delivery?.address

  const downloadReceipt = () => {
    if (!receipt) return
    const lines = [
      'LUNA CYANA — BIÊN NHẬN THANH TOÁN (không phải hoá đơn VAT)',
      `Mã đơn: ${session.orderId ?? session.id}`,
      ...session.items.map((i) => `${i.product_name}: ${money(i.line_total)}`),
      `Giảm giá: -${money(session.discount)}`,
      `Tiền cọc cấn trừ: -${money(session.depositCredit)}`,
      `VAT: ${money(session.tax)}`,
      `Phí giao hàng: ${money(receipt.shipping)}`,
      `Tổng thanh toán: ${money(receipt.total)}`,
      `Phương thức: ${METHOD_LABEL[receipt.method] ?? receipt.method}`,
      `Mã giao dịch: ${receipt.paymentId}`,
      `Thời gian: ${fullTime(receipt.paidAt)}`,
    ].join('\n')
    const url = URL.createObjectURL(new Blob([lines], { type: 'text/plain;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `bien-nhan-${session.orderId ?? session.id}.txt`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Con dấu thành công */}
      <section className="relative overflow-hidden rounded-luna border border-luna-primary/30 bg-gradient-to-b from-luna-elevated/80 to-luna-card p-6 text-center sm:p-10">
        <div className="pointer-events-none absolute left-1/2 top-0 h-1 w-2/3 -translate-x-1/2 bg-gradient-to-r from-transparent via-luna-primary to-transparent" aria-hidden="true" />
        <span className="mx-auto grid size-20 place-items-center rounded-full bg-luna-primary text-luna-on-primary shadow-[0_0_48px_rgb(116_220_229/0.5)]"><Icon name="check_circle" className="text-5xl" /></span>
        <h1 className="mt-5 text-2xl font-semibold text-luna-text sm:text-3xl">Đơn <span className="luna-num text-luna-primary">#{session.orderId ?? session.id.slice(0, 8)}</span> đã được ghi nhận</h1>
        <p className="mx-auto mt-2 max-w-xl text-sm text-luna-body">
          Cảm ơn bạn đã tin chọn Luna Cyana. Thanh toán đã hoàn tất{user?.user_mail ? <> và thông tin đơn được gắn với tài khoản <span className="text-luna-text">{user.user_mail}</span></> : ''}.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Pill tone="warn" dot>Đơn: chờ người bán chuẩn bị</Pill>
          <Pill tone="ok" icon="verified">Thanh toán: đã trả qua {METHOD_LABEL[receipt?.method ?? ''] ?? '—'}</Pill>
        </div>
      </section>

      {/* Tiến trình giao hàng */}
      <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-semibold text-luna-text"><Icon name="local_shipping" className="text-xl text-luna-primary" />Tiến trình giao hàng</h2>
          <span className="rounded-full border border-luna-line px-3 py-1 text-[11px] text-luna-body">Đơn vị: GHN Express</span>
        </div>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => {
            const state = s.done ? 'done' : i === current ? 'now' : 'next'
            return (
              <li key={s.title} className={`rounded-luna-sm border p-4 ${state === 'now' ? 'border-luna-primary/50 bg-luna-primary/5' : state === 'done' ? 'border-luna-success/30 bg-luna-success/5' : 'border-luna-line bg-luna-surface/40 opacity-70'}`}>
                <div className="flex items-center justify-between">
                  <span className={`grid size-9 place-items-center rounded-full ${state === 'done' ? 'bg-luna-success/15 text-luna-success' : state === 'now' ? 'bg-luna-primary/15 text-luna-primary' : 'bg-luna-elevated text-luna-body'}`}>
                    <Icon name={state === 'done' ? 'check' : state === 'now' ? 'hourglass_top' : s.icon} className="text-lg" />
                  </span>
                  <span className="luna-num text-[10px] text-luna-body">Bước {pad2(i + 1)}/04</span>
                </div>
                <p className="mt-3 text-sm font-semibold text-luna-text">{s.title}</p>
                <p className="mt-1 break-words text-xs text-luna-body">{s.text}</p>
              </li>
            )
          })}
        </ol>
        <p className="mt-4 text-xs text-luna-body">Trạng thái sau khi tạo vận đơn sẽ được cập nhật khi hệ thống đồng bộ với GHN.</p>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <section className="flex flex-col gap-4 rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6 lg:col-span-7">
          <h2 className="text-base font-semibold text-luna-text">Sản phẩm trong đơn</h2>
          <ul className="flex flex-col gap-3">
            {session.items.map((i) => (
              <li key={i.cart_product_id} className="flex items-center gap-4 rounded-luna-sm border border-luna-line bg-luna-surface/50 p-3">
                <div className="size-16 shrink-0 overflow-hidden rounded-luna-sm bg-luna-elevated"><FallbackImg src={i.image_url} categoryName="" alt="" /></div>
                <div className="min-w-0 flex-1">
                  <p className="luna-num text-[11px] text-luna-primary">Lô #{i.lot_number}</p>
                  <p className="line-clamp-2 text-sm font-semibold text-luna-text">{i.product_name}</p>
                  {i.warehouse_name && <p className="text-xs text-luna-body">Kho: {i.warehouse_name}</p>}
                </div>
                <p className="luna-num shrink-0 text-sm font-semibold text-luna-text">{money(i.line_total)}</p>
              </li>
            ))}
          </ul>
          <Ledger
            rows={[
              { label: 'Tạm tính', value: money(session.subtotal) },
              ...(session.discount > 0 ? [{ label: 'Giảm giá', value: `− ${money(session.discount)}`, tone: 'text-luna-success' }] : []),
              ...(session.depositCredit > 0 ? [{ label: 'Tiền cọc cấn trừ', value: `− ${money(session.depositCredit)}`, tone: 'text-luna-success' }] : []),
              { label: 'Thuế VAT', value: money(session.tax) },
              { label: 'Phí giao hàng GHN', value: money(receipt?.shipping ?? 0) },
              { label: 'Tổng đã thanh toán', value: money(receipt?.total ?? 0), tone: 'text-luna-primary', strong: true },
            ]}
          />
        </section>

        <aside className="flex flex-col gap-5 lg:col-span-5">
          <InfoCard icon="pin_drop" title="Địa chỉ nhận hàng">
            {address ? (
              <>
                <p className="font-semibold text-luna-text">{address.name}</p>
                <p className="luna-num">{address.phone}</p>
                <p>{addressLine(address)}</p>
              </>
            ) : <p>—</p>}
          </InfoCard>
          <InfoCard icon="account_balance_wallet" title="Thanh toán">
            <Row k="Phương thức" v={METHOD_LABEL[receipt?.method ?? ''] ?? '—'} />
            <Row k="Mã giao dịch" v={<span className="break-all font-mono text-xs">{receipt?.paymentId ?? '—'}</span>} />
            <Row k="Thời gian" v={fullTime(receipt?.paidAt)} />
          </InfoCard>
        </aside>
      </div>

      <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Link to="/buyer/orders" className={`${btnPrimary} !px-8 !py-3`}>Xem đơn mua<Icon name="arrow_forward" className="text-base" /></Link>
        <button type="button" onClick={downloadReceipt} className={`${btnGhost} !py-3`}><Icon name="download" className="text-base" />Tải biên nhận</button>
        <Link to="/buyer/auctions" className={`${btnGhost} !py-3`}><Icon name="explore" className="text-base" />Tiếp tục mua sắm</Link>
      </div>
    </div>
  )
}

function Summary({ session, total }: { session: CheckoutSession; total: number | null }) {
  return (
    <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-semibold text-luna-text">Tóm tắt đơn hàng</h2>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-luna-body">{session.items.length} sản phẩm</span>
      </div>
      <ul className="mb-4 flex flex-col gap-3">
        {session.items.map((i) => (
          <li key={i.cart_product_id} className="flex items-center gap-3">
            <div className="size-14 shrink-0 overflow-hidden rounded-luna-sm bg-luna-elevated"><FallbackImg src={i.image_url} categoryName="" alt="" /></div>
            <p className="line-clamp-2 min-w-0 flex-1 text-sm font-medium text-luna-text">{i.product_name}</p>
          </li>
        ))}
      </ul>
      <Ledger
        rows={[
          { label: 'Tạm tính', value: money(session.subtotal) },
          ...(session.discount > 0 ? [{ label: 'Giảm giá', value: `− ${money(session.discount)}`, tone: 'text-luna-success' }] : []),
          ...(session.depositCredit > 0 ? [{ label: 'Tiền cọc cấn trừ', value: `− ${money(session.depositCredit)}`, tone: 'text-luna-success' }] : []),
          { label: 'Thuế VAT', value: money(session.tax) },
          { label: 'Phí giao hàng GHN', value: session.pendingShipping != null ? money(session.pendingShipping) : session.receipt ? money(session.receipt.shipping) : '—' },
          { label: 'Tổng thanh toán', value: total != null ? money(total) : '—', tone: 'text-luna-primary', strong: true },
        ]}
      />
    </section>
  )
}

function InfoCard({ icon, title, children }: { icon: string; title: string; children: ReactNode }) {
  return (
    <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5">
      <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-luna-text"><Icon name={icon} className="text-lg text-luna-primary" />{title}</p>
      <div className="flex flex-col gap-1.5 text-sm text-luna-body">{children}</div>
    </section>
  )
}

function Row({ k, v }: { k: string; v: ReactNode }) {
  return <div className="flex items-start justify-between gap-3"><span>{k}</span><span className="text-right text-luna-text">{v}</span></div>
}

function Variant({ tone, icon, tag, title, text, children }: { tone: 'alert' | 'warn' | 'cyan'; icon: string; tag: string; title: string; text: string; children: ReactNode }) {
  const cls = tone === 'alert' ? 'border-luna-danger/40 bg-luna-danger-fill/30 text-luna-danger' : tone === 'warn' ? 'border-luna-primary/40 bg-luna-primary/10 text-luna-primary-soft' : 'border-luna-primary/30 bg-luna-elevated/60 text-luna-primary'
  return (
    <section className={`mx-auto flex w-full max-w-2xl flex-col items-center gap-4 rounded-luna border p-8 text-center ${cls}`}>
      <span className="grid size-16 place-items-center rounded-full bg-current/10"><Icon name={icon} className="text-4xl" /></span>
      <span className="text-[11px] font-semibold uppercase tracking-[0.2em]">{tag}</span>
      <h1 className="text-2xl font-semibold text-luna-text">{title}</h1>
      <p className="max-w-md text-sm leading-relaxed text-luna-body">{text}</p>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">{children}</div>
    </section>
  )
}
