import { request } from './httpClient'
import type { WalletTopup } from '../walletService'

export interface SellerWalletTransaction {
  transaction_id: number
  /** PAYOUT / RETURN_SHIPPING_FEE / CONSIGNMENT_FEE / CONSIGNMENT_FEE_REFUND / GHN_COMPENSATION / FORFEIT_SHARE / ... */
  type: string
  amount: number
  status: string
  /** null với giao dịch cũ chưa ghi thời điểm */
  created_at: string | null
  order_id: string | null
  auction_id: number | null
  /** Mã lần nạp VNPAY; null với TOP_UP là số dư cộng tay (dữ liệu mẫu) */
  topup_reference?: string | null
}

export interface SellerWallet {
  balance: number
  held_balance: number
  status: string
  /** Phí gửi trả bạn chịu nhưng ví chưa đủ để trừ */
  pending_charges: number
  transactions: SellerWalletTransaction[]
  /** Nạp VNPAY đang bật cho môi trường này và ví đang hoạt động */
  topup_enabled: boolean
  /** 20 lần nạp gần nhất */
  topups: WalletTopup[]
}

/** GET /seller/wallet — Ví Luna Cyana của Seller: số dư và giao dịch gần nhất */
export const sellerWallet = () => request<SellerWallet>('GET', '/seller/wallet')
