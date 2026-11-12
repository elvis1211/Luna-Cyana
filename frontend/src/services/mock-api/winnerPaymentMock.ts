// MOCK API — Thanh toán của người thắng phiên (dùng khi VITE_USE_MOCK_API=true)
import type { WinnerPayment, WinnerPaymentInput, WinnerPaymentResult } from '../../types/winnerPayment'
import { ApiError } from '../apiError'
import { getMockWin } from './bidMock'
import { mockDelay } from './mockUtils'

/** winner.pay.timeout_h = 24 (Đặc tả bàn giao Dev §7) */
const PAY_WINDOW_MS = 24 * 3_600_000
const PAID = new Map<string, string>()
const REPLAY = new Map<string, WinnerPaymentResult>()

function build(auctionId: string): WinnerPayment {
  const win = getMockWin(auctionId)
  if (!win) throw new ApiError(404, 'Bạn không phải người thắng phiên này hoặc phiên chưa kết thúc.')
  const due = Date.parse(win.ended_at) + PAY_WINDOW_MS
  const paidAt = PAID.get(auctionId) ?? null
  return {
    auction_id: auctionId,
    product_name: win.product_name,
    image_url: win.image_url,
    winning_price: win.winning_price,
    deposit_applied: win.deposit,
    remaining_amount: Math.max(0, win.winning_price - win.deposit),
    payment_due_at: new Date(due).toISOString(),
    status: paidAt ? 'PAID' : Date.now() > due ? 'TRANSACTION_NOT_COMPLETED' : 'AWAITING_PAYMENT',
    paid_at: paidAt,
  }
}

export async function getWinnerPayment(auctionId: string): Promise<WinnerPayment> {
  await mockDelay()
  return build(auctionId)
}

/** Mock VNPAY Sandbox: thanh toán thành công ngay, không chuyển hướng */
export async function payWinner(auctionId: string, body: WinnerPaymentInput, idempotencyKey: string): Promise<WinnerPaymentResult> {
  await mockDelay()
  const replay = REPLAY.get(idempotencyKey)
  if (replay) return replay
  if (!body.address_id) throw new ApiError(400, 'Chọn địa chỉ nhận hàng.')
  const current = build(auctionId)
  if (current.status === 'PAID') throw new ApiError(409, 'Phiên này đã được thanh toán.')
  if (current.status === 'TRANSACTION_NOT_COMPLETED') throw new ApiError(409, 'Đã quá hạn 24 giờ; giao dịch không hoàn tất và tiền cọc bị tịch thu.')
  PAID.set(auctionId, new Date().toISOString())
  const result: WinnerPaymentResult = { status: 'PAID', payment_url: null }
  REPLAY.set(idempotencyKey, result)
  return result
}
