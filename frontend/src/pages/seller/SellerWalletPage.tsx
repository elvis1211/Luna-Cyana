import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { Banner, PageHeader, StatTile } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, relativeDay } from '../../components/buyer/buyerStyles'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { useAsync } from '../../components/guest/useAsync'
import { Icon } from '../../components/common/Icon'
import { sellerWallet } from '../../services/api/sellerWalletApi'
import { WALLET_TX } from '../../components/seller/wallet/walletTxLabels'
import { sellerDirectOrderHref } from '../../utils/directOrderPaths'
import { SellerTopupCard } from '../../components/seller/wallet/SellerTopupCard'
import { processTopupReturn } from '../../services/walletService'
import { getErrorMessage } from '../../services/apiError'

/** Ví Luna Cyana của Seller: số dư nhận từ giải ngân và các khoản trừ (phí ký gửi, phí gửi trả) */
export function SellerWalletPage() {
  const [version, setVersion] = useState(0)
  const res = useAsync(sellerWallet, `seller-wallet-${version}`)
  const w = res.data
  const [returned, setReturned] = useState<{ tone: 'ok' | 'alert' | 'warn'; text: string } | null>(null)

  // VNPAY chuyển về trang này sau khi nạp: gửi vnp_* cho backend xác nhận, xoá khỏi URL rồi tải lại ví
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (!params.get('vnp_TxnRef')) return
    let active = true
    const fields: Record<string, string> = {}
    params.forEach((value, k) => { if (k.startsWith('vnp_')) fields[k] = value })
    processTopupReturn(fields, '/seller/wallet')
      .then((t) => active && setReturned(t.status === 'SUCCESS'
        ? { tone: 'ok', text: `Đã nạp ${money(t.amount)} vào ví.` }
        : t.status === 'FAILED' ? { tone: 'alert', text: 'Giao dịch VNPAY không thành công, ví không bị trừ tiền.' }
        : { tone: 'warn', text: 'VNPAY chưa trả kết quả cuối, hệ thống sẽ tự cập nhật.' }))
      .catch((e) => active && setReturned({ tone: 'warn', text: `Hệ thống chưa xác nhận được giao dịch. ${getErrorMessage(e)}` }))
      .finally(() => {
        const clean = new URL(window.location.href)
        for (const k of [...clean.searchParams.keys()]) if (k.startsWith('vnp_')) clean.searchParams.delete(k)
        window.history.replaceState({}, '', `${clean.pathname}${clean.search}${clean.hash}`)
        if (active) setVersion((v) => v + 1)
      })
    return () => { active = false }
  }, [])
  return (
    <SellerLayout title="Ví Luna Cyana">
      <div className="flex flex-col gap-6">
        <PageHeader
          trail={['Kênh người bán', 'Ví Luna Cyana']}
          title="Ví Luna Cyana"
          text="Tiền bán hàng được giải ngân vào ví. Phí ký gửi và phí gửi trả hàng được trừ từ ví; bạn có thể nạp thêm qua VNPAY."
          aside={<Link to="/seller/revenue" className={btnPrimary}><Icon name="payments" className="text-base" />Doanh thu</Link>}
        />
        {returned && <Banner tone={returned.tone} icon={returned.tone === 'ok' ? 'check_circle' : returned.tone === 'alert' ? 'error' : 'pending'}>{returned.text}</Banner>}
        {res.loading && !w ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <div key={i} className="h-32 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" />)}</div>
        ) : !w ? (
          <EmptyBlock icon="cloud_off" title="Không tải được ví" text={res.error || 'Vui lòng thử lại sau.'}>
            <button type="button" onClick={() => window.location.reload()} className={btnPrimary}>Tải lại</button>
          </EmptyBlock>
        ) : (
          <>
            <section aria-label="Số dư ví" className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
              <StatTile label="Số dư khả dụng" icon="account_balance_wallet" value={<span className="text-luna-primary">{money(w.balance)}</span>} sub="Tiền đã giải ngân, dùng được ngay" />
              <StatTile label="Đang giữ" icon="lock" value={money(w.held_balance)} sub="Tiền cọc đấu giá đang khoá" />
              <StatTile label="Phí chờ trừ" icon="pending" value={<span className={w.pending_charges > 0 ? 'text-luna-danger' : ''}>{money(w.pending_charges)}</span>}
                sub={w.pending_charges > 0 ? 'Ví chưa đủ, sẽ trừ khi có tiền' : 'Không có khoản nào'} />
            </section>
            {w.status !== 'ACTIVE' && <Banner tone="alert" icon="block">Ví đang bị tạm khoá. Liên hệ Luna Cyana để được hỗ trợ.</Banner>}
            <SellerTopupCard enabled={w.topup_enabled} suggest={w.pending_charges > w.balance ? w.pending_charges - w.balance : undefined} />

            <section aria-labelledby="wallet-history" className="flex flex-col gap-3">
              <h2 id="wallet-history" className="text-xl font-semibold text-luna-text">Lịch sử giao dịch</h2>
              {w.transactions.length === 0 ? (
                <EmptyBlock icon="receipt_long" title="Chưa có giao dịch" text="Khi đơn được giải ngân, tiền sẽ vào ví và hiện ở đây.">
                  <Link to="/seller/revenue" className={btnGhost}>Xem doanh thu</Link>
                </EmptyBlock>
              ) : (
                <ul className="divide-y divide-luna-line/60 overflow-hidden rounded-luna border border-luna-line bg-luna-elevated/40">
                  {w.transactions.map((t) => {
                    const base = WALLET_TX[t.type] ?? { label: t.type, sign: 1 as const, icon: 'swap_horiz' }
                    // TOP_UP không có mã VNPAY: số dư cộng sẵn khi tạo dữ liệu mẫu, không phải lần nạp thật
                    const meta = t.type === 'TOP_UP' && !t.topup_reference ? { ...base, label: 'Số dư ban đầu (dữ liệu mẫu)', icon: 'database' } : base
                    const plus = meta.sign > 0
                    return (
                      <li key={t.transaction_id} className="flex items-center gap-3 px-4 py-3">
                        <span className={`grid size-10 shrink-0 place-items-center rounded-full ${plus ? 'bg-luna-success/10 text-luna-success' : 'bg-luna-danger/10 text-luna-danger'}`}>
                          <Icon name={meta.icon} className="text-lg" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-luna-text">{meta.label}</span>
                          <span className="luna-num block text-xs text-luna-body">
                            {t.created_at ? relativeDay(t.created_at, true) : '—'}
                            {t.order_id && <> · <Link to={sellerDirectOrderHref(t.order_id)} className="text-luna-primary hover:underline">{t.order_id}</Link></>}
                            {t.status !== 'SUCCESS' && ` · ${t.status}`}
                          </span>
                        </span>
                        <span className={`luna-num text-right text-sm font-semibold ${plus ? 'text-luna-success' : 'text-luna-danger'}`}>
                          {plus ? '+' : '−'}{money(t.amount)}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
              {w.topups.some((t) => t.status === 'PENDING') && (
                <p className="text-xs text-luna-body">Có lần nạp VNPAY đang chờ kết quả, số dư sẽ cập nhật khi VNPAY xác nhận.</p>
              )}
              <p className="text-xs text-luna-body">Rút tiền từ ví về tài khoản ngân hàng chưa có trong bản MVP.</p>
            </section>
          </>
        )}
      </div>
    </SellerLayout>
  )
}
