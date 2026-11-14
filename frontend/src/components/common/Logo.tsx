import { LunaLogo } from '../guest/LunaUi'

/** Logo thương hiệu dùng ở navbar Buyer/Seller và console Staff/Admin: cùng logo Luna Cyana của trang chủ. */
export function Logo({ size = 'md', className = '' }: { size?: 'sm' | 'md'; className?: string }) {
  return <LunaLogo size={size} className={className} />
}
