import { Link } from 'react-router-dom'
import type { Complaint, ComplaintReason } from '../../types/support'
import { staffComplaintPath } from '../../utils/staffPaths'
import { STATUS_LABEL, agoText } from './supportStyles'

// Thành phần dùng chung cho khu Chăm sóc khách hàng (Staff nhóm SUPPORT)

const REASON: Record<ComplaintReason, { label: string; className: string }> = {
  DEFECTIVE: { label: 'Hàng lỗi', className: 'bg-amber-300/10 text-amber-300' },
  DAMAGED: { label: 'Bể vỡ', className: 'bg-red-400/15 text-red-400' },
  NOT_AS_DESCRIBED: { label: 'Sai mô tả', className: 'bg-[#03111c] text-stone-100' },
  MISSING_PARTS: { label: 'Thiếu phụ kiện', className: 'bg-[#03111c] text-stone-100' },
}

export function ReasonPill({ reason }: { reason: ComplaintReason }) {
  const r = REASON[reason]
  return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-2.5 py-1 text-sm font-semibold ${r.className}`}>{r.label}</span>
}

const GRID = 'md:grid md:grid-cols-[minmax(0,1.6fr)_minmax(0,0.8fr)_minmax(0,1fr)_auto] md:items-center md:gap-6'

/** Bảng khiếu nại dạng các hàng tách rời: sản phẩm, lý do, người mua + thời gian, nút xử lý */
export function ComplaintTable({ items, now, showStatus = false }: { items: Complaint[]; now: number; showStatus?: boolean }) {
  return (
    <div role="table" aria-label="Danh sách khiếu nại" className="flex flex-col gap-3">
      <div role="row" className={`hidden px-6 pb-1 font-mono text-xs font-bold uppercase tracking-[0.12em] text-stone-400 ${GRID}`}>
        <span role="columnheader">Sản phẩm đấu giá</span>
        <span role="columnheader">Lý do</span>
        <span role="columnheader">Người mua</span>
        <span role="columnheader" className="text-right">Thao tác</span>
      </div>
      {items.map((c) => (
        <div
          role="row"
          key={c.complaint_id}
          className={`flex flex-col gap-3 rounded-xl bg-[#0a2537]/70 px-5 py-4 transition hover:bg-[#0a2537] md:px-6 ${GRID}`}
        >
          <div role="cell" className="min-w-0">
            <p className="truncate text-base font-semibold text-stone-50" title={c.product_name}>
              {c.product_name}
            </p>
            {showStatus && <p className="mt-0.5 text-xs text-stone-400">{STATUS_LABEL[c.status]}</p>}
          </div>
          <div role="cell">
            <ReasonPill reason={c.reason} />
          </div>
          <div role="cell" className="min-w-0">
            <p className="truncate text-base text-stone-100">{c.buyer_name}</p>
            <p className="font-mono text-xs text-stone-400">{agoText(c.created_at, now)}</p>
          </div>
          <div role="cell" className="md:text-right">
            <Link
              to={staffComplaintPath(c.complaint_id)}
              className="inline-flex min-h-10 items-center justify-center rounded-lg bg-amber-300 px-5 text-sm font-bold text-amber-950 transition hover:bg-amber-200"
            >
              {c.status === 'NEW' ? 'Xử lý' : 'Xem'}
            </Link>
          </div>
        </div>
      ))}
    </div>
  )
}

export function SupportFooter() {
  return (
    <footer className="flex flex-col gap-2 border-t border-white/5 pt-6 text-sm text-stone-400 sm:flex-row sm:items-center sm:justify-between">
      <p>© 2026 BLUEMOON Customer Support Operations · Internal Operations Only</p>
      <p className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-amber-300">
        <span aria-hidden className="size-1.5 rounded-full bg-amber-300" /> Live secure node // CSKH-DESK-01
      </p>
    </footer>
  )
}
