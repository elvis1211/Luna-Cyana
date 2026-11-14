import { createContext, useContext } from 'react'
import type { BuyerWallet } from '../../services/walletService'
import type { BidSummary } from '../../types/bid'
import type { UserProfile } from '../../types/profile'

/** Dữ liệu dùng chung của khung Buyer (header, sidebar) — trang con đọc lại qua useBuyerShell() thay vì gọi API lần nữa. */
export interface BuyerShellData {
  wallet: BuyerWallet | null
  summary: BidSummary | null
  profile: UserProfile | null
  /** Tải lại ví, tổng quan đặt giá và hồ sơ (vd. sau khi nạp tiền, đặt cọc, sửa hồ sơ) */
  refresh: () => void
}

export const BuyerShellContext = createContext<BuyerShellData | null>(null)

export function useBuyerShell(): BuyerShellData {
  const ctx = useContext(BuyerShellContext)
  if (!ctx) throw new Error('useBuyerShell phải nằm trong <BuyerLayout>')
  return ctx
}

/** Chữ cái đầu cho avatar: "Nguyễn Minh Anh" → "MA" */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const pick = parts.length === 1 ? parts[0].slice(0, 2) : parts[parts.length - 2][0] + parts[parts.length - 1][0]
  return pick.toUpperCase()
}

/** Phát sự kiện để header/sidebar tải lại số dư (trang ví, trang đặt cọc gọi sau khi tiền thay đổi) */
export const notifyWalletChanged = () => window.dispatchEvent(new Event('nexus:wallet-changed'))

