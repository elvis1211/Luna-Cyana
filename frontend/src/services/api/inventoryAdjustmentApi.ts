// Gọi API thật — Điều chỉnh tồn kho hiện vật (API đề xuất, chưa có trong API_LIST v0.6)
import type { AdjustmentInput, AdjustmentList, AdjustmentParams, InventoryAdjustment, VaultItem } from '../../types/inventoryAdjustment'
import { request, toQuery } from './httpClient'

const BASE = '/staff/warehouse/adjustments'
const id = (v: string) => encodeURIComponent(v)

/** Hiện vật đang lưu kho có thể điều chỉnh */
export const listVaultItems = () => request<VaultItem[]>('GET', '/staff/warehouse/vault-items')

export const listAdjustments = (params: AdjustmentParams = {}) => request<AdjustmentList>('GET', `${BASE}${toQuery({ ...params })}`)

/** multipart/form-data: thông tin yêu cầu + tệp bằng chứng */
export function createAdjustment(input: AdjustmentInput) {
  const form = new FormData()
  form.append('item_id', input.item_id)
  form.append('type', input.type)
  form.append('amount', String(input.amount))
  form.append('direction', input.direction)
  form.append('reason', input.reason)
  input.evidence.forEach((f) => form.append('evidence', f))
  return request<InventoryAdjustment>('POST', BASE, form)
}

/** Ký duyệt cấp hiện tại (L1 hoặc L2); backend chặn người tạo và người đã ký L1 */
export const approveAdjustment = (adjustmentId: string) => request<InventoryAdjustment>('POST', `${BASE}/${id(adjustmentId)}/approve`)

export const rejectAdjustment = (adjustmentId: string, reason: string) =>
  request<InventoryAdjustment>('POST', `${BASE}/${id(adjustmentId)}/reject`, { reason })
