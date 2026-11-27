import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getErrorMessage } from '../../../services/apiError'
import { staffV08Service } from '../../../services/staffV08Service'
import type { CancelPolicy, CancelRequest } from '../../../services/api/staffV08Api'
import { formatViDateTime } from '../../../utils/format'

const card = 'rounded-lg border border-white/5 bg-luna-surface'
const vnd = (n: number | null | undefined) => (n == null ? '—' : `${n.toLocaleString('vi-VN')} đ`)
const STATUS: Record<string, string> = { PENDING: 'Chờ Admin duyệt', APPROVED: 'Đã huỷ phiên', REJECTED: 'Admin từ chối', WITHDRAWN: 'Đã rút đơn', VOID: 'Hết hiệu lực' }

/**
 * Huỷ phiên đấu giá của nhóm AUCTION (v0.8 mục 6.8, BR-STA-05, BR-AUC-06): Reserve dưới ngưỡng (mặc định 50 triệu) thì huỷ ngay,
 * từ ngưỡng thì gửi Admin duyệt. Huỷ phiên đã có bid: hoàn 100% cọc, không phạt ai, không sửa lịch sử bid.
 */
export function StaffAuctionCancelPage() {
  const [params] = useSearchParams()
  const [auctionId, setAuctionId] = useState(params.get('auction') ?? '')
  const [policy, setPolicy] = useState<CancelPolicy | null>(null)
  const [reason, setReason] = useState('')
  const [evidence, setEvidence] = useState('')
  const [rows, setRows] = useState<CancelRequest[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    staffV08Service.listCancellations().then((r) => setRows(r.data)).catch((e) => setError(getErrorMessage(e)))
  }, [tick])

  const check = async () => {
    if (!auctionId.trim()) return
    setBusy(true)
    setError('')
    setPolicy(null)
    try {
      setPolicy(await staffV08Service.cancelPolicy(auctionId.trim()))
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const submit = async () => {
    if (!policy || !reason.trim()) return
    setBusy(true)
    setError('')
    try {
      const urls = evidence.split(/\s+/).map((s) => s.trim()).filter(Boolean)
      const r = await staffV08Service.cancelAuction(auctionId.trim(), reason.trim(), urls)
      setNotice(r.status === 'PENDING' ? `Đã gửi đơn ${r.request_id} lên Admin duyệt.` : `Đã huỷ phiên, hoàn ${r.refunded_deposits} khoản cọc.`)
      setPolicy(null)
      setReason('')
      setEvidence('')
      setTick((t) => t + 1)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const withdraw = async (id: string) => {
    setBusy(true)
    try {
      await staffV08Service.withdrawCancellation(id)
      setTick((t) => t + 1)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-semibold text-luna-text sm:text-4xl">Huỷ phiên đấu giá</h1>
        <p className="mt-1 text-sm text-luna-body">Reserve dưới ngưỡng: bạn tự quyết. Từ ngưỡng trở lên: gửi Admin duyệt. Phiên có bid được hoàn 100% cọc, không phạt ai.</p>
      </header>

      <section className={`${card} flex flex-col gap-3 p-5`}>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex-1 text-sm text-luna-body">Mã phiên
            <input value={auctionId} onChange={(e) => { setAuctionId(e.target.value); setPolicy(null) }} placeholder="AUC-001"
              className="mt-1 w-full rounded-lg border border-luna-line bg-luna-bg px-3 py-2 text-sm text-luna-text" />
          </label>
          <button type="button" disabled={busy || !auctionId.trim()} onClick={() => void check()} className="rounded-lg border border-luna-line px-4 py-2 text-sm text-luna-text hover:border-luna-primary/60 disabled:opacity-50">Kiểm tra</button>
        </div>
        {policy && (
          <>
            <p className={`rounded-lg border p-3 text-sm ${policy.requires_admin ? 'border-luna-primary/40 text-luna-primary-soft' : 'border-luna-success/40 text-luna-success'}`}>
              Reserve {vnd(policy.reserve_price)} · ngưỡng {vnd(policy.threshold)}: {policy.requires_admin ? 'phải gửi Admin duyệt.' : 'bạn huỷ được ngay.'}
              {!policy.cancellable && ' Phiên này không huỷ được (đã kết thúc hoặc đang có đơn chờ duyệt).'}
            </p>
            {policy.cancellable && (
              <>
                <label className="text-sm text-luna-body">Lý do (bắt buộc)
                  <textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full rounded-lg border border-luna-line bg-luna-bg px-3 py-2 text-sm text-luna-text" />
                </label>
                <label className="text-sm text-luna-body">Bằng chứng (đường dẫn, cách nhau bởi dấu cách, tối đa 10)
                  <input value={evidence} onChange={(e) => setEvidence(e.target.value)} className="mt-1 w-full rounded-lg border border-luna-line bg-luna-bg px-3 py-2 text-sm text-luna-text" />
                </label>
                <button type="button" disabled={busy || !reason.trim()} onClick={() => void submit()}
                  className="inline-flex min-h-11 items-center justify-center rounded-lg border border-luna-danger/50 bg-luna-danger-fill/30 px-3 text-sm font-semibold text-luna-danger disabled:opacity-50">
                  {policy.requires_admin ? 'Gửi đơn huỷ lên Admin' : 'Huỷ phiên ngay'}
                </button>
              </>
            )}
          </>
        )}
        {notice && <p role="status" className="text-sm text-luna-success">{notice}</p>}
        {error && <p role="alert" className="text-sm text-luna-danger">{error}</p>}
      </section>

      <section className={`${card} p-5`}>
        <h2 className="text-lg font-semibold text-luna-text">Đơn huỷ phiên</h2>
        {!rows ? <div className="mt-3 h-24 animate-pulse rounded-lg bg-luna-bg" /> : rows.length === 0 ? <p className="mt-2 text-sm text-luna-muted">Chưa có đơn huỷ nào.</p> : (
          <ul className="mt-3 flex flex-col gap-2">
            {rows.map((r) => (
              <li key={r.request_id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-luna-line p-3 text-sm">
                <span className="min-w-0">
                  <span className="block font-semibold text-luna-text">{r.product_name} <span className="luna-num text-xs font-normal text-luna-muted">{r.auction_id} · {r.request_id}</span></span>
                  <span className="block text-xs text-luna-muted">{r.requested_by.name} · {formatViDateTime(r.created_at)} · Reserve {vnd(r.reserve_price)}{r.direct ? ' · huỷ trực tiếp' : ''}</span>
                  <span className="block text-xs text-luna-body">{r.reason}{r.decision_note ? ` · Admin: ${r.decision_note}` : ''}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="rounded-full border border-luna-line px-2.5 py-0.5 text-xs text-luna-text">{STATUS[r.status] ?? r.status}</span>
                  {r.status === 'PENDING' && <button type="button" disabled={busy} onClick={() => void withdraw(r.request_id)} className="text-xs text-luna-body underline">Rút đơn</button>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
