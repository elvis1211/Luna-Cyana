/** Shared terminal states: public room and checkout must agree. */
export const isAuctionClosed = (status: string) => ['ENDED', 'CANCELLED', 'UNSOLD'].includes(status)

export interface ViewerOrder {
  order_id: string
  payment_status: string
  order_status?: string
}
type AuctionAction = { kind: 'ORDER' | 'PAY' | 'NONE'; href?: string }
export function auctionAction(auctionId: string, status: string, mine: boolean, order?: ViewerOrder | null): AuctionAction {
  if (order && ['PAID', 'HELD', 'REFUNDED'].includes(order.payment_status)) {
    return { kind: 'ORDER', href: '/buyer/orders/' + encodeURIComponent(auctionId) }
  }
  if (status === 'ENDED' && mine) {
    return { kind: 'PAY', href: '/auction/' + encodeURIComponent(auctionId) + '/pay' }
  }
  return { kind: 'NONE' }
}
