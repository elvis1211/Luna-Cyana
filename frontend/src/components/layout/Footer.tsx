import { BRAND } from '../../utils/constants'

export function Footer() {
  const col = (title: string, items: string[]) => (
    <div className="flex flex-col gap-2">
      <h3 className="pb-1 text-sm font-bold uppercase tracking-wider text-amber-300">{title}</h3>
      {items.map((t) => (
        <span key={t} className="text-sm leading-5 text-stone-300">{t}</span>
      ))}
    </div>
  )
  return (
    <footer className="border-t border-white/5 bg-[#010a11]/60">
      <div className="mx-auto flex max-w-7xl flex-col gap-12 px-6 pb-10 pt-16 lg:px-16">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="flex flex-col gap-4 md:pr-6">
            <span className="font-display text-3xl font-bold uppercase leading-none text-stone-50">{BRAND}</span>
            <p className="max-w-sm text-sm leading-5 text-stone-300">
              Sàn mua bán và đấu giá hàng hiệu, đồ sưu tầm. Mọi sản phẩm đều được kiểm duyệt trước khi lên sàn.
            </p>
          </div>
          {col('Danh mục nổi bật', ['Đồng hồ', 'Túi xách hàng hiệu', 'Trang sức & đá quý', 'Đồ cổ', 'Tranh nghệ thuật'])}
          {col('Dịch vụ', ['Bán trực tiếp', 'Ký gửi đấu giá Online', 'Ký gửi đấu giá Premium', 'Đổi trả trong 7 ngày', 'Hỗ trợ khách hàng'])}
          <div className="flex flex-col gap-2">
            <h3 className="pb-1 text-sm font-bold uppercase tracking-wider text-amber-300">Cam kết</h3>
            <div className="rounded-lg border border-white/5 p-3 text-xs leading-5 text-stone-300">
              <div className="font-semibold text-amber-300">Kiểm duyệt trước khi bán</div>
              Hồ sơ sản phẩm được bộ phận kiểm duyệt xem xét.
            </div>
            <div className="rounded-lg border border-white/5 p-3 text-xs leading-5 text-stone-300">
              <div className="font-semibold text-amber-300">Thanh toán an toàn</div>
              VNPAY và COD; tiền chỉ giải ngân sau 7 ngày nhận hàng.
            </div>
          </div>
        </div>
        <div className="flex flex-col justify-between gap-4 border-t border-white/5 pt-10 text-xs text-stone-400 md:flex-row">
          <span>© 2026 {BRAND}. Bảo lưu mọi quyền.</span>
          <span className="flex flex-wrap gap-x-4">
            <span>Điều khoản giao dịch</span>•<span>Chính sách đổi trả</span>•<span>Chính sách bảo mật</span>
          </span>
        </div>
      </div>
    </footer>
  )
}
