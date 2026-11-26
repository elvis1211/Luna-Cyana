/** Nhãn giao dịch ví của Seller: sign +1 cộng vào ví, -1 trừ khỏi ví */
export const WALLET_TX: Record<string, { label: string; sign: 1 | -1; icon: string }> = {
  PAYOUT: { label: 'Giải ngân tiền bán hàng', sign: 1, icon: 'payments' },
  RETURN_SHIPPING_FEE: { label: 'Phí gửi trả hàng', sign: -1, icon: 'assignment_return' },
  CONSIGNMENT_FEE: { label: 'Phí dịch vụ ký gửi', sign: -1, icon: 'move_to_inbox' },
  CONSIGNMENT_FEE_REFUND: { label: 'Hoàn phí ký gửi', sign: 1, icon: 'undo' },
  GHN_COMPENSATION: { label: 'GHN bồi thường hàng hư', sign: 1, icon: 'local_shipping' },
  FORFEIT_SHARE: { label: 'Phần cọc tịch thu', sign: 1, icon: 'gavel' },
  TOP_UP: { label: 'Nạp tiền VNPAY', sign: 1, icon: 'add_card' },
  REFUND: { label: 'Hoàn tiền', sign: 1, icon: 'undo' },
  PAYMENT: { label: 'Thanh toán đơn', sign: -1, icon: 'shopping_bag' },
  DEPOSIT_LOCK: { label: 'Khoá tiền cọc đấu giá', sign: -1, icon: 'lock' },
  DEPOSIT_REFUND: { label: 'Hoàn tiền cọc', sign: 1, icon: 'lock_open' },
  DEPOSIT_APPLIED: { label: 'Cọc trừ vào tiền mua', sign: -1, icon: 'gavel' },
  DEPOSIT_FORFEIT: { label: 'Cọc bị tịch thu', sign: -1, icon: 'gavel' },
}
