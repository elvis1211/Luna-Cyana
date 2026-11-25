/** Loại phiên đấu giá: Premium (hàng đã gửi về kho Luna Cyana và được kiểm tra) hoặc Online (Seller tự giữ hàng) */
export type AuctionServiceType = 'PREMIUM' | 'ONLINE'

/** Giá trị trên URL (?loai=) ↔ giá trị API service_type */
export const KIND_PARAM: Record<string, AuctionServiceType> = { premium: 'PREMIUM', online: 'ONLINE' }
