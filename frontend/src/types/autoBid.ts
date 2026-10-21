/** Body của PUT /auto-bids/{auction_id} */
export interface AutoBidPayload {
  max_bid_amount: number
  bid_increment: number
}

export type AutoBidStatus = 'ACTIVE' | 'LIMIT_EXCEEDED' | 'DEACTIVATED' | 'ENDED'

export interface AutoBidResponse {
  message: string
  auto_bid_id: string
  auction_id: string
  max_bid_amount: number
  bid_increment: number
  status: AutoBidStatus
}

/** GET /auto-bids/{auction_id} */
export interface AutoBidDetail {
  auto_bid_id: string
  auction_id: string
  max_bid_amount: number
  bid_increment: number
  status: AutoBidStatus
  current_auto_bid_amount: number
  limit_exceeded: boolean
}

/** DELETE /auto-bids/{auction_id} */
export interface DeactivateAutoBidResponse {
  message: string
  auction_id: string
}
