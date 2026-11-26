import { Icon } from '../common/Icon'
import { LEGAL_PATHS, NEW_TAB } from '../../utils/legalPaths'

/** Liên kết Điều khoản sử dụng / Chính sách bảo mật trên sidebar Buyer và Seller: mở ở tab mới */
export function LegalLinks() {
  const item = 'flex items-center justify-between rounded-luna-sm px-3.5 py-2 text-sm text-luna-body transition-colors hover:bg-luna-elevated hover:text-luna-text'
  return (
    <>
      <a href={LEGAL_PATHS.terms} {...NEW_TAB} className={item}>
        <span className="flex items-center gap-3"><Icon name="gavel" className="text-xl" />Điều khoản sử dụng</span>
        <Icon name="open_in_new" className="text-sm text-luna-muted" />
      </a>
      <a href={LEGAL_PATHS.privacy} {...NEW_TAB} className={item}>
        <span className="flex items-center gap-3"><Icon name="shield_lock" className="text-xl" />Chính sách bảo mật</span>
        <Icon name="open_in_new" className="text-sm text-luna-muted" />
      </a>
    </>
  )
}
