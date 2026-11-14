// Mock API — Ví người mua. "Cổng VNPAY" giả lập: link thanh toán quay thẳng về /buyer/wallet kèm vnp_ResponseCode=00.
import { ApiError } from '../apiError'
import type { BuyerWallet, WalletTopup } from '../walletService'
import { mockDelay } from './mockUtils'

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString()
const STORE = 'nexus_mock_wallet'
const seedWallet: BuyerWallet = {
  balance: 125_000_000,
  heldBalance: 50_000_000,
  status: 'ACTIVE',
  topupEnabled: true,
  topups: [
    { reference: 'TOPUP-88192', amount: 50_000_000, status: 'SUCCESS', paymentUrl: '', createdAt: ago(95), expiresAt: ago(80), paidAt: ago(94) },
    { reference: 'TOPUP-87941', amount: 25_000_000, status: 'SUCCESS', paymentUrl: '', createdAt: ago(60 * 24 * 3), expiresAt: ago(60 * 24 * 3 - 15), paidAt: ago(60 * 24 * 3 - 1) },
    { reference: 'TOPUP-87310', amount: 5_000_000, status: 'FAILED', paymentUrl: '', createdAt: ago(60 * 24 * 6), expiresAt: ago(60 * 24 * 6 - 15), paidAt: null },
  ],
}
// Lưu vào sessionStorage để giữ giao dịch qua lần tải lại trang khi "VNPAY" chuyển hướng về
function load(): BuyerWallet {
  try {
    const raw = sessionStorage.getItem(STORE)
    if (raw) return JSON.parse(raw) as BuyerWallet
  } catch {
    /* bỏ qua, dùng dữ liệu mẫu */
  }
  return structuredClone(seedWallet)
}
const wallet = load()
function save() {
  try {
    sessionStorage.setItem(STORE, JSON.stringify(wallet))
  } catch {
    /* trình duyệt chặn lưu trữ: chỉ giữ trong bộ nhớ */
  }
}
const keys = new Map<string, WalletTopup>()

export async function getWallet(): Promise<BuyerWallet> {
  await mockDelay()
  return structuredClone(wallet)
}

export async function createTopupRequest(amount: number, idempotencyKey: string): Promise<WalletTopup> {
  await mockDelay()
  const seen = keys.get(idempotencyKey)
  if (seen) return structuredClone(seen)
  if (!Number.isInteger(amount) || amount < 10_000 || amount > 50_000_000) throw new ApiError(400, 'Số tiền nạp từ 10.000 đến 50.000.000 VND')
  const reference = `TOPUP-${Date.now().toString().slice(-6)}`
  const back = new URL('/buyer/wallet', window.location.origin)
  back.searchParams.set('vnp_TxnRef', reference)
  back.searchParams.set('vnp_Amount', String(amount * 100))
  back.searchParams.set('vnp_ResponseCode', '00')
  const topup: WalletTopup = { reference, amount, status: 'PENDING', paymentUrl: back.toString(), createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(), paidAt: null }
  wallet.topups.unshift(topup)
  keys.set(idempotencyKey, topup)
  save()
  return structuredClone(topup)
}

export async function processTopupReturn(fields: Record<string, string>): Promise<WalletTopup> {
  await mockDelay()
  const t = wallet.topups.find((x) => x.reference === fields.vnp_TxnRef)
  if (!t) throw new ApiError(404, 'Không tìm thấy giao dịch nạp')
  if (t.status === 'PENDING') {
    if (fields.vnp_ResponseCode === '00') {
      t.status = 'SUCCESS'
      t.paidAt = new Date().toISOString()
      wallet.balance += t.amount
    } else t.status = 'FAILED'
    save()
  }
  return structuredClone(t)
}
