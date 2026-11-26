import { useRef, useState } from 'react'
import { btnPrimary } from '../../buyer/buyerStyles'
import { money } from '../../guest/lunaFormat'
import { Icon } from '../../common/Icon'
import { useAuth } from '../../../state/authStore'
import { TOPUP_MAX, TOPUP_MIN, createTopup } from '../../../services/walletService'
import { getErrorMessage } from '../../../services/apiError'

const QUICK = [100_000, 500_000, 1_000_000, 5_000_000]
const groupDigits = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')

/** Seller nạp Ví Luna Cyana qua VNPAY (để trả phí ký gửi, phí gửi trả); VNPAY quay về /seller/wallet */
export function SellerTopupCard({ enabled, suggest }: { enabled: boolean; suggest?: number }) {
  const { user } = useAuth()
  const [digits, setDigits] = useState(suggest && suggest >= TOPUP_MIN ? String(Math.ceil(suggest)) : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const amount = Number(digits || '0')
  const valid = Number.isInteger(amount) && amount >= TOPUP_MIN && amount <= TOPUP_MAX

  async function submit() {
    if (lock.current || !user || !enabled || !valid) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const t = await createTopup(amount, String(user.user_id), '/seller/wallet')
      if (t.status === 'PENDING') window.location.assign(t.paymentUrl)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="seller-topup" className="flex flex-col gap-4 rounded-luna border border-luna-line bg-luna-elevated/50 p-5">
      <div>
        <h2 id="seller-topup" className="flex items-center gap-2 text-lg font-semibold text-luna-text"><Icon name="add_card" className="text-xl text-luna-primary" />Nạp tiền qua VNPAY</h2>
        <p className="mt-1 text-xs text-luna-body">Nạp để trả phí dịch vụ ký gửi và phí gửi trả hàng. Hạn mức mỗi lần {money(TOPUP_MIN)} – {money(TOPUP_MAX)}.</p>
      </div>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <label htmlFor="seller-topup-amount" className="sr-only">Số tiền muốn nạp</label>
        <div className={`flex items-center gap-2 rounded-luna-sm border bg-luna-input px-4 ${valid || !digits ? 'border-luna-line focus-within:border-luna-primary' : 'border-luna-danger/60'}`}>
          <span className="text-lg font-semibold text-luna-input-ink/60">₫</span>
          <input id="seller-topup-amount" inputMode="numeric" autoComplete="off" placeholder="0" disabled={busy || !enabled}
            value={groupDigits(digits)} aria-invalid={!valid && !!digits}
            onChange={(e) => setDigits(e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 9))}
            className="luna-num min-w-0 flex-1 bg-transparent py-3 text-xl font-bold text-luna-input-ink outline-none placeholder:text-luna-input-ink/40 disabled:opacity-50" />
        </div>
        {!valid && digits && <p className="text-xs text-luna-danger">Vui lòng nhập trong hạn mức {money(TOPUP_MIN)} – {money(TOPUP_MAX)}.</p>}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {QUICK.map((v) => (
            <button key={v} type="button" disabled={busy || !enabled} aria-pressed={amount === v} onClick={() => setDigits(String(v))}
              className={`luna-num rounded-luna-sm border px-2 py-2 text-sm font-semibold transition-colors disabled:opacity-40 ${amount === v ? 'border-luna-primary bg-luna-primary/10 text-luna-primary' : 'border-luna-line text-luna-body hover:text-luna-text'}`}>
              {money(v)}
            </button>
          ))}
        </div>
        {!enabled && <p className="text-xs text-luna-warning">Nạp tiền VNPAY chưa được bật ở môi trường này hoặc ví đang bị khoá.</p>}
        {error && <p role="alert" className="text-xs text-luna-danger">{error}</p>}
        <button type="submit" disabled={busy || !valid || !enabled} className={btnPrimary}>
          <Icon name="payments" className="text-base" />{busy ? 'Đang mở VNPAY…' : 'Nạp qua VNPAY'}
        </button>
      </form>
    </section>
  )
}
