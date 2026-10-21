import type { DepositStatus } from './bid'

/** GET /deposits/requirement?auction_id= */
export interface DepositRequirement {
  auction_id: string
  required_amount: number
  currency: string
  wallet_available_balance: number
  is_sufficient: boolean
  is_registered: boolean
}

/** POST /deposits/register — body { auction_id } (header: Idempotency-Key) */
export interface RegisterDepositResponse {
  message: string
  deposit_id: string
  auction_id: string
  required_amount: number
  currency: string
  status: DepositStatus
  wallet: { balance: number; held_balance: number }
}
