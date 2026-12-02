// Gọi API thật — dashboard kho của Staff OPERATIONS.
// Backend chưa có endpoint này; đường dẫn dưới đây là đề xuất, cần đối chiếu khi backend làm xong.
import type {
  InboundIssuePayload,
  InboundListParams,
  InboundListResponse,
  InboundReceiveDetail,
  InboundReceivePayload,
  OutboundHandoverResult,
  OutboundListParams,
  OutboundListResponse,
  ReturnFlagPayload,
  ReturnInspectionPayload,
  ReturnItem,
  ReturnListParams,
  ReturnListResponse,
  ReturnTagCheck,
  WarehouseDashboard,
  WarehouseMap,
} from '../../types/warehouse'
import { request, toQuery } from './httpClient'

/** GET /staff/warehouse/dashboard — số liệu ca trực, kiện cần xử lý, lịch bàn giao, môi trường kho */
export const getWarehouseDashboard = (params: { q?: string; page: number; size: number }) =>
  request<WarehouseDashboard>('GET', `/staff/warehouse/dashboard${toQuery({ ...params })}`)

/** GET /staff/warehouse/inbound-orders — đơn gửi kho, lọc theo trạng thái/phương thức/khoảng ngày (đề xuất) */
export const listInboundOrders = (params: InboundListParams) =>
  request<InboundListResponse>('GET', `/staff/warehouse/inbound-orders${toQuery({ ...params })}`)

/** GET /staff/warehouse/inbound-orders/{id}/receive — thông tin để tiếp nhận một kiện: khai báo, seal, vị trí kho còn trống (đề xuất) */
export const getInboundReceiveDetail = (orderId: string) =>
  request<InboundReceiveDetail>('GET', `/staff/warehouse/inbound-orders/${encodeURIComponent(orderId)}/receive`)

/** POST /staff/warehouse/inbound-orders/{id}/receive — multipart: biên bản kiểm đếm + 4 ảnh khui kiện (đề xuất, INBOUND.RECEIVE) */
export const receiveInboundOrder = (orderId: string, payload: InboundReceivePayload) => {
  const form = new FormData()
  form.append('measured_weight_kg', String(payload.measured_weight_kg))
  form.append('box_intact', String(payload.box_intact))
  form.append('seal_intact', String(payload.seal_intact))
  if (payload.location_id) form.append('location_id', payload.location_id)
  form.append('note', payload.note)
  for (const [k, v] of Object.entries(payload.checklist ?? {})) form.append(k, String(!!v))
  for (const [slot, file] of Object.entries(payload.photos)) form.append(`photo_${slot.toLowerCase()}`, file)
  return request<InboundReceiveDetail>('POST', `/staff/warehouse/inbound-orders/${encodeURIComponent(orderId)}/receive`, form)
}

/** POST /staff/warehouse/inbound-orders/{id}/ghn-demo/arrived — GHN demo: ghi nhận GHN đã lấy hàng và giao kiện ký gửi tới kho */
export const ghnDemoArrived = (orderId: string) =>
  request<InboundReceiveDetail>('POST', `/staff/warehouse/inbound-orders/${encodeURIComponent(orderId)}/ghn-demo/arrived`)

/** POST /staff/warehouse/inbound-orders/{id}/issue — báo cáo sai lệch / vỡ hỏng, kiện không được nhập kho (đề xuất) */
export const reportInboundIssue = (orderId: string, payload: InboundIssuePayload) =>
  request<InboundReceiveDetail>('POST', `/staff/warehouse/inbound-orders/${encodeURIComponent(orderId)}/issue`, payload)

/** GET /staff/warehouse/outbound-orders — kiện chờ xuất kho, lọc theo trạng thái/đơn vị vận chuyển (đề xuất) */
export const listOutboundOrders = (params: OutboundListParams) =>
  request<OutboundListResponse>('GET', `/staff/warehouse/outbound-orders${toQuery({ ...params })}`)

/** POST /staff/warehouse/outbound-orders/handover — ký biên bản bàn giao lô kiện đã niêm phong (đề xuất, OUTBOUND.DISPATCH) */
export const handoverOutboundOrders = (orderIds: string[]) =>
  request<OutboundHandoverResult>('POST', '/staff/warehouse/outbound-orders/handover', { order_ids: orderIds })

/** POST /staff/warehouse/outbound-orders/{id}/ghn-demo/delivered — GHN demo: kiện đơn đấu giá đã bàn giao được giao thành công */
export const ghnDemoDelivered = (orderId: string) =>
  request<{ order_id: string; order_status: string; delivered_at: string }>('POST', `/staff/warehouse/outbound-orders/${encodeURIComponent(orderId)}/ghn-demo/delivered`)

const returnPath = (id: string) => `/staff/warehouse/returns/${encodeURIComponent(id)}`

/** GET /staff/warehouse/returns — kiện hoàn trả theo khiếu nại đã duyệt (đề xuất) */
export const listReturns = (params: ReturnListParams) => request<ReturnListResponse>('GET', `/staff/warehouse/returns${toQuery({ ...params, premium: params.premium ? 'true' : undefined })}`)

/** POST /staff/warehouse/returns/{id}/arrive — xác nhận đã nhận kiện từ bưu tá, chuyển sang kiểm tra */
export const confirmReturnArrival = (id: string) => request<ReturnItem>('POST', `${returnPath(id)}/arrive`)

/** POST /staff/warehouse/returns/{id}/verify-tag — server so mã RFID/NFC quét được với mã dán lúc xuất kho */
export const verifyReturnTag = (id: string, tagCode: string) => request<ReturnTagCheck>('POST', `${returnPath(id)}/verify-tag`, { tag_code: tagCode })

function evidenceForm(fields: Record<string, string>, video: Blob | null, photos: Blob[]) {
  const form = new FormData()
  for (const [k, v] of Object.entries(fields)) form.append(k, v)
  if (video) form.append('video', video, 'unboxing.webm')
  photos.forEach((p, i) => form.append('photos', p, `evidence-${i + 1}.jpg`))
  return form
}

/** POST /staff/warehouse/returns/{id}/accept — biên bản nghiệm thu hoàn hàng (multipart: video bóc hộp + ảnh) */
export const completeReturnInspection = (id: string, p: ReturnInspectionPayload) =>
  request<ReturnItem>(
    'POST',
    `${returnPath(id)}/accept`,
    evidenceForm(
      { resolution: p.resolution, packaging_ok: String(p.packaging_ok), tag_code: p.tag_code, wear_matches_original: String(p.wear_matches_original), note: p.note },
      p.video,
      p.photos,
    ),
  )

/** POST /staff/warehouse/returns/{id}/flag — cảnh báo nghi vấn sai lệch / tráo hàng, chuyển khoang cách ly */
export const flagReturnMismatch = (id: string, p: ReturnFlagPayload) =>
  request<ReturnItem>('POST', `${returnPath(id)}/flag`, evidenceForm({ reason: p.reason, tag_code: p.tag_code ?? '' }, p.video, p.photos))

/** GET /staff/warehouse/map — sơ đồ kho: ô, kiện trong từng ô, kiện chưa xếp ô */
export const getWarehouseMap = (warehouseId?: number) =>
  request<WarehouseMap>('GET', `/staff/warehouse/map${toQuery({ warehouse_id: warehouseId })}`)

/** POST /staff/warehouse/map/assign — xếp hoặc chuyển kiện vào ô; backend từ chối nếu kiện nặng hơn sức chịu tải của ô */
export const assignWarehouseSlot = (inboundId: string, slotCode: string) =>
  request<WarehouseMap>('POST', '/staff/warehouse/map/assign', { inbound_id: inboundId, slot_code: slotCode })
