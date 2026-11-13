import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Eyebrow } from '../components/common/Eyebrow'
import { Icon } from '../components/common/Icon'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { CONSIGNMENT_STATUS, SERVICE_LABEL } from '../components/seller-product/consignmentLabels'
import { Photo } from '../components/staff/ReviewGallery'
import { chipMuted, reviewCard } from '../components/staff/reviewStyles'
import { getErrorMessage } from '../services/apiError'
import { consignmentService } from '../services/consignmentService'
import type { ConsignmentSummary } from '../types/consignment'
import { formatViDateTime } from '../utils/format'

/** Danh sách yêu cầu dịch vụ ký gửi của Seller (thay cho việc Seller tự tạo phiên đấu giá). */
export function SellerConsignmentsPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [rows, setRows] = useState<ConsignmentSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? null)

  useEffect(() => {
    if ((location.state as { notice?: string } | null)?.notice) navigate(location.pathname, { replace: true, state: null })
  }, [location, navigate])

  useEffect(() => {
    let active = true
    consignmentService
      .listConsignments()
      .then((res) => active && setRows(res.data))
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 py-10 sm:px-8 lg:px-16">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-2">
            <Eyebrow>KÝ GỬI ĐẤU GIÁ</Eyebrow>
            <h1 className="bm-ui-title text-3xl text-stone-50">Yêu cầu ký gửi</h1>
            <p className="max-w-2xl text-sm text-stone-400">
              Chọn sản phẩm đã duyệt trong Kho Ký Gửi để đăng ký dịch vụ Online hoặc Premium. Bộ phận đấu giá sẽ đề xuất giá, phí và lập phiên cho bạn.
            </p>
          </div>
          <Link to="/seller/inventory?kho=CONSIGNMENT" className="nx-gold inline-flex min-h-10 shrink-0 items-center gap-2 self-start px-5 sm:self-auto">
            <Icon name="add" className="text-lg!" /> Đăng ký từ Kho Ký Gửi
          </Link>
        </header>

        {notice && (
          <div role="status" className="rounded-xl border border-amber-300/30 bg-amber-300/[0.07] px-4 py-3 text-sm text-amber-200">
            {notice}
          </div>
        )}

        {error ? (
          <div role="alert" className={`text-sm text-red-300 ${reviewCard}`}>Không tải được danh sách. {error}</div>
        ) : !rows ? (
          <p className="text-sm text-stone-400">Đang tải…</p>
        ) : rows.length === 0 ? (
          <div className={`text-center ${reviewCard}`}>
            <Icon name="gavel" className="text-4xl! text-stone-600" />
            <p className="mt-2 text-sm text-stone-400">Bạn chưa có yêu cầu ký gửi nào.</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {rows.map((row) => (
              <li key={row.consignment_id}>
                <Link
                  to={`/seller/consignments/${encodeURIComponent(row.consignment_id)}`}
                  className="flex flex-col gap-4 rounded-xl border border-white/5 bg-[#061b2a] p-4 transition hover:border-amber-300/30 md:flex-row md:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    {row.cover_url ? <Photo url={row.cover_url} alt="" className="size-14 shrink-0 rounded-lg object-cover" /> : <span className="size-14 shrink-0 rounded-lg bg-[#0a2537]" />}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-stone-50">{row.product_name}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <span className={chipMuted}>{SERVICE_LABEL[row.service_type]}</span>
                        <span className={CONSIGNMENT_STATUS[row.status].cls}>{CONSIGNMENT_STATUS[row.status].label}</span>
                      </div>
                    </div>
                  </div>
                  <p className="shrink-0 text-xs text-stone-500">Cập nhật {formatViDateTime(row.updated_at)}</p>
                  <Icon name="chevron_right" className="hidden text-stone-500 md:block" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
      <Footer />
    </div>
  )
}
