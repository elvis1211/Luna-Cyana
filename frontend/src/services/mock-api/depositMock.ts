// MOCK API — Deposit (dùng khi VITE_USE_MOCK_API=true)
// Mô phỏng: /deposits/requirement, /deposits/register
import type { DepositRequirement, RegisterDepositResponse } from '../../types/deposit'
import { ApiError } from '../apiError'
import { findMockLot, mockRequiredDeposit } from './liveAuctionMock'
import { mockDelay } from './mockUtils'

const CURRENCY = 'VND'
/** Ví người dùng mock (giữ trong bộ nhớ trong suốt phiên) */
// Đủ để đặt cọc 10% cho các lot mẫu (lot lớn nhất có giá khởi điểm 12 tỷ → cọc 1,2 tỷ)
const WALLET = { balance: 2_000_000_000, held_balance: 0 }
/** auction_id -> deposit đã khóa */
const DEPOSITS = new Map<string, RegisterDepositResponse>()
const IDEMPOTENCY = new Map<string, RegisterDepositResponse>()

export const isMockDepositRegistered = (auctionId: string) => DEPOSITS.has(auctionId)
/** Số tiền cọc đã khoá của một phiên (0 nếu chưa đặt cọc) */
export const mockDepositAmount = (auctionId: string) => DEPOSITS.get(auctionId)?.required_amount ?? 0

function lotOrThrow(auctionId: string) {
  if (!auctionId) throw new ApiError(400, 'Thiếu mã phiên đấu giá')
  const lot = findMockLot(auctionId)
  if (!lot) throw new ApiError(404, 'Không tìm thấy phiên đấu giá')
  return lot
}

export async function requirement(auction_id: string): Promise<DepositRequirement> {
  await mockDelay()
  const lot = lotOrThrow(auction_id)
  const required_amount = mockRequiredDeposit(lot.starting_price)
  const available = WALLET.balance - WALLET.held_balance
  return {
    auction_id,
    required_amount,
    currency: CURRENCY,
    wallet_available_balance: available,
    is_sufficient: DEPOSITS.has(auction_id) || available >= required_amount,
    is_registered: DEPOSITS.has(auction_id),
  }
}

export async function register(auction_id: string, idempotencyKey: string): Promise<RegisterDepositResponse> {
  await mockDelay()
  const replay = IDEMPOTENCY.get(idempotencyKey)
  if (replay) return replay
  const lot = lotOrThrow(auction_id)
  const existing = DEPOSITS.get(auction_id)
  if (existing) return { ...existing, message: 'Already registered' }
  if (lot.status === 'ENDED' || lot.status === 'CANCELLED' || Date.parse(lot.end_time) <= Date.now())
    throw new ApiError(409, 'Phiên đã kết thúc')

  const required_amount = mockRequiredDeposit(lot.starting_price)
  if (WALLET.balance - WALLET.held_balance < required_amount) throw new ApiError(402, 'Số dư ví không đủ')

  WALLET.held_balance += required_amount
  const res: RegisterDepositResponse = {
    message: 'Deposit locked',
    deposit_id: `DEP-${String(DEPOSITS.size + 1).padStart(3, '0')}`,
    auction_id,
    required_amount,
    currency: CURRENCY,
    status: 'LOCKED',
    wallet: { ...WALLET },
  }
  DEPOSITS.set(auction_id, res)
  IDEMPOTENCY.set(idempotencyKey, res)
  return res
}
