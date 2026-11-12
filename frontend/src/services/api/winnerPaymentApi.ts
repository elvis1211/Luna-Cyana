// Gọi API thật — thanh toán của người thắng phiên (Đặc tả bàn giao Dev §5.6)
import type { WinnerPayment, WinnerPaymentInput, WinnerPaymentResult } from '../../types/winnerPayment'
import { request } from './httpClient'

/** GET /auctions/{id}/winner-payment — số tiền còn phải trả và hạn 24 giờ (API bổ sung để hiển thị) */
export const getWinnerPayment = (auctionId: string) =>
  request<WinnerPayment>('GET', `/auctions/${encodeURIComponent(auctionId)}/winner-payment`)

/** POST /auctions/{id}/winner-payment — trả (giá chốt − cọc) trong 24 giờ; trả về URL VNPAY */
export const payWinner = (auctionId: string, body: WinnerPaymentInput, idempotencyKey: string) =>
  request<WinnerPaymentResult>('POST', `/auctions/${encodeURIComponent(auctionId)}/winner-payment`, body, { 'Idempotency-Key': idempotencyKey })
