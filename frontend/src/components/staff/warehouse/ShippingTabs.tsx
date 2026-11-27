import { Link, useLocation } from 'react-router-dom'
import { Icon } from '../../common/Icon'
import { STAFF_WAREHOUSE_PATHS } from '../../../utils/staffPaths'

/**
 * Hai luồng của mục "Xuất kho & Vận chuyển" dùng chung một chỗ trên menu:
 * - Bàn giao từ kho: hàng nằm trong kho Luna Cyana (đấu giá/ký gửi), niêm phong rồi bàn giao cho hãng vận chuyển.
 * - Đơn Mua trên sàn: người bán tự gửi qua GHN, kho chỉ ghi nhận sự kiện GHN và xử lý chậm lấy hàng.
 */
const TABS = [
  { to: STAFF_WAREHOUSE_PATHS.outbound, label: 'Bàn giao từ kho', hint: 'Hàng trong kho · niêm phong & ký biên bản', icon: 'local_shipping' },
  { to: STAFF_WAREHOUSE_PATHS.directOrders, label: 'Đơn Mua trên sàn', hint: 'Người bán gửi GHN · ghi nhận sự kiện', icon: 'storefront' },
] as const

export function ShippingTabs() {
  const { pathname } = useLocation()
  return (
    <nav aria-label="Luồng xuất kho & vận chuyển" className="grid grid-cols-1 gap-2 sm:inline-grid sm:grid-cols-2 sm:self-start">
      {TABS.map((t) => {
        const active = pathname.startsWith(t.to)
        return (
          <Link
            key={t.to}
            to={t.to}
            aria-current={active ? 'page' : undefined}
            className={`flex items-center gap-3 rounded-luna-sm border px-4 py-2.5 transition-colors ${
              active ? 'border-luna-primary/50 bg-luna-primary/10' : 'border-luna-line bg-luna-elevated/40 hover:border-luna-primary/30'
            }`}
          >
            <Icon name={t.icon} className={`text-xl ${active ? 'text-luna-primary' : 'text-luna-muted'}`} />
            <span className="min-w-0">
              <span className={`block text-sm font-semibold ${active ? 'text-luna-primary-soft' : 'text-luna-text'}`}>{t.label}</span>
              <span className="block text-xs text-luna-body">{t.hint}</span>
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
