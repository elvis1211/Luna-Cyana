import { NavLink } from 'react-router-dom'
import { Icon } from '../common/Icon'

/** Thanh con "Thiết lập gian hàng": Hồ sơ & gian hàng / Điểm uy tín (theo Hồ_sơ_seller.html) */
export function SellerAccountTabs({ score }: { score?: number | null }) {
  const cls = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 whitespace-nowrap border-b-2 px-1 pb-3 text-sm font-medium transition-colors ${isActive ? 'border-luna-cyan text-luna-cyan' : 'border-transparent text-luna-mist hover:text-luna-ink'}`
  return (
    <nav aria-label="Thiết lập gian hàng" className="flex gap-6 overflow-x-auto border-b border-luna-line">
      <NavLink to="/seller/profile" className={cls}><Icon name="storefront" className="text-lg" />Hồ sơ & gian hàng</NavLink>
      <NavLink to="/seller/trust" className={cls}>
        <Icon name="workspace_premium" className="text-lg" />Điểm uy tín
        {score != null && <span className="luna-num rounded-full bg-luna-cyan/15 px-2 py-0.5 text-[11px] font-bold text-luna-cyan">{score}</span>}
      </NavLink>
      <span className="flex cursor-not-allowed items-center gap-2 whitespace-nowrap border-b-2 border-transparent px-1 pb-3 text-sm text-luna-mist/50" aria-disabled="true">
        <Icon name="account_balance" className="text-lg" />Tài khoản nhận tiền<span className="rounded-full bg-luna-high px-1.5 py-0.5 text-[9px] font-semibold tracking-wider">SẮP CÓ</span>
      </span>
    </nav>
  )
}
