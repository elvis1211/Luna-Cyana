import { useEffect, useState } from 'react'
import { ApiError } from '../../services/apiError'
import { getWallet } from '../../services/walletService'
import type { PayMethod } from '../../types/directOrder'

/** Mã lỗi backend khi hết hàng vì chính Buyer đang có đơn VNPAY chờ thanh toán giữ sản phẩm (v0.8.2) */
export const PENDING_HOLD_CODE = 'PENDING_VNPAY_HOLD'

export const WALLET_NAME = 'Ví Luna Cyana'

/** Số dư Ví Luna Cyana; tải lại khi ví thay đổi (nạp, trả đơn) */
export function useWalletBalance(): number | null {
  const [balance, setBalance] = useState<number | null>(null)
  useEffect(() => {
    let alive = true
    const load = () => { getWallet().then((w) => { if (alive) setBalance(w.balance) }, () => { if (alive) setBalance(null) }) }
    load()
    window.addEventListener('nexus:wallet-changed', load)
    return () => { alive = false; window.removeEventListener('nexus:wallet-changed', load) }
  }, [])
  return balance
}

/** Tổng thanh toán vượt số dư thì không cho đặt bằng ví */
export function walletShort(method: PayMethod, balance: number | null, total: number | null | undefined): boolean {
  return method === 'WALLET' && (balance == null || total == null || balance < total)
}

export function isPendingHold(err: unknown): err is ApiError {
  return err instanceof ApiError && err.code === PENDING_HOLD_CODE
}

/** Giỏ Mua trên sàn đổi (thêm, sửa, đặt hàng): header cập nhật số sản phẩm; detail = số mới, không có thì tải lại */
export const DIRECT_CART_CHANGED = 'nexus:direct-cart-changed'
export const notifyDirectCartChanged = (count?: number) =>
  window.dispatchEvent(new CustomEvent(DIRECT_CART_CHANGED, { detail: count }))
