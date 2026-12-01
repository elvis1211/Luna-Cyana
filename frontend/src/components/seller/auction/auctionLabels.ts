import type { PillTone } from '../../buyer/BuyerUi'
import type { SellerAuction, SellerAuctionFormat, SellerAuctionStatus } from '../../../types/sellerAuction'

export const AUCTION_STATUS: Record<SellerAuctionStatus, { label: string; tone: PillTone; icon: string }> = {
  ACTIVE: { label: 'Đang diễn ra', tone: 'alert', icon: 'radio_button_checked' },
  SCHEDULED: { label: 'Sắp mở', tone: 'cyan', icon: 'event_upcoming' },
  PENDING_REVIEW: { label: 'Chờ duyệt', tone: 'warn', icon: 'hourglass_top' },
  REJECTED: { label: 'Bị từ chối', tone: 'alert', icon: 'cancel' },
  DRAFT: { label: 'Bản nháp', tone: 'mute', icon: 'draft' },
  ENDED: { label: 'Đã kết thúc', tone: 'mute', icon: 'flag' },
  CANCELLED: { label: 'Đã huỷ', tone: 'mute', icon: 'block' },
}

export const FORMAT_LABEL: Record<SellerAuctionFormat, string> = {
  LIVE_STREAMING: 'Phát trực tiếp',
  TIMED: 'Đấu giá theo giờ',
  EVENING_SALE: 'Phiên tối',
}

/** Kết quả của phiên đã kết thúc */
export function auctionOutcome(a: SellerAuction): { label: string; tone: PillTone } | null {
  if (a.status !== 'ENDED') return null
  if (a.hammer_price == null) return { label: 'Không có người thắng', tone: 'mute' }
  if (a.settlement_status === 'COMPLETED') return { label: 'Người mua đã thanh toán', tone: 'ok' }
  if (a.settlement_status === 'VOIDED') return { label: 'Đã huỷ kết quả · cọc đã hoàn', tone: 'mute' }
  return { label: 'Chờ người thắng thanh toán', tone: 'warn' }
}

/** Phiên còn huỷ được: chưa bắt đầu hoặc chưa có lượt đặt giá (theo quy tắc backend) */
export const canCancel = (a: SellerAuction, now: number) =>
  a.status === 'DRAFT' || (a.status === 'SCHEDULED' && Date.parse(a.start_time) > now) || (a.status === 'ACTIVE' && a.bid_count === 0)
