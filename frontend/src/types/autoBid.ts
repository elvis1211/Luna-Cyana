/** Body của PUT /auto-bids/{auction_id} */
export interface AutoBidPayload {
  max_bid_amount: number
  bid_increment: number
}

export interface AutoBidResponse {
  message: string
  auto_bid_id: string
  auction_id: string
  max_bid_amount: number
  bid_increment: number
  status: 'ACTIVE' | 'LIMIT_EXCEEDED' | 'DEACTIVATED' | 'ENDED'
}
