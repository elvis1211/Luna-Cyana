import type { InventoryType } from '../../../types/reviewTask'

/** Tên hai kho trên giao diện Kênh người bán (theo Kho_seller.html) */
export const KHO_LABEL: Record<InventoryType, string> = {
  DIRECT_SALE: 'Bán trực tiếp',
  CONSIGNMENT: 'Ký gửi đấu giá',
}
