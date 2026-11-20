// MOCK API — khiếu nại trả hàng của người mua (dùng khi VITE_USE_MOCK_API=true)
import type { BuyerComplaint, BuyerComplaintInput } from '../api/buyerComplaintApi'

const store: BuyerComplaint[] = []

export const createComplaint = async (input: BuyerComplaintInput): Promise<BuyerComplaint> => {
  const now = new Date().toISOString()
  const item: BuyerComplaint = {
    complaint_id: `CMP-${String(store.length + 1).padStart(3, '0')}`,
    order_id: 'ORD-001',
    product_id: 'PRD-001',
    product_name: `Sản phẩm của phiên ${input.auction_id}`,
    image_url: null,
    reason: input.reason,
    status: 'NEW',
    created_at: now,
    updated_at: now,
    statement: input.statement,
    window_ends_at: null,
  }
  store.unshift(item)
  return item
}

export const listMyComplaints = async () => ({ data: store.map((c) => ({ ...c })) })
