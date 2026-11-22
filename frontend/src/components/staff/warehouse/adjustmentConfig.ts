import type { AdjustmentType } from '../../../types/inventoryAdjustment'

export const ADJ_TYPE: Record<AdjustmentType, { label: string; icon: string }> = {
  DECREASE: { label: 'Giảm (hư hại / hao mòn)', icon: 'trending_down' },
  INCREASE: { label: 'Tăng (sau phục chế)', icon: 'trending_up' },
  WRITE_OFF: { label: 'Xuất huỷ sau giám định', icon: 'delete_forever' },
  COUNT_DIFF: { label: 'Sai lệch kiểm kê', icon: 'fact_check' },
}

