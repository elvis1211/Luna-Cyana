// Nhãn hiển thị cho dịch vụ ký gửi
import type { ConsignmentServiceType, ConsignmentStatus } from '../../types/consignment'
import type { PillTone } from '../buyer/BuyerUi'

export const SERVICE_LABEL: Record<ConsignmentServiceType, string> = {
  ONLINE: 'Ký gửi Online',
  PREMIUM: 'Ký gửi Premium',
}

export const SERVICE_DESC: Record<ConsignmentServiceType, string> = {
  ONLINE: 'Bạn tự giữ hàng. Bộ phận đấu giá dùng ảnh và hồ sơ đã duyệt để định giá và lập phiên; bạn tự giao hàng khi có người thắng.',
  PREMIUM: 'Sau khi trả phí, bạn gửi hàng về kho Luna Cyana. Kho xác nhận nhận hàng, chụp ảnh chuyên nghiệp và giao hàng thay bạn.',
}

export const CONSIGNMENT_STATUS: Record<ConsignmentStatus, { label: string; tone: PillTone }> = {
  SUBMITTED: { label: 'Chờ bộ phận đấu giá xem xét', tone: 'warn' },
  PROPOSED: { label: 'Có đề xuất mới', tone: 'cyan' },
  REVISION_REQUESTED: { label: 'Đang xem lại đề xuất', tone: 'warn' },
  ACCEPTED: { label: 'Chờ thanh toán phí', tone: 'cyan' },
  FEE_PAID: { label: 'Đã trả phí · chờ lên lịch', tone: 'warn' },
  INBOUND_CREATED: { label: 'Chờ gửi hàng về kho', tone: 'cyan' },
  RECEIVED: { label: 'Kho đã nhận hàng · chờ lên lịch', tone: 'warn' },
  DISCREPANCY: { label: 'Hàng có sai khác', tone: 'alert' },
  SCHEDULED: { label: 'Đã lên lịch phiên', tone: 'ok' },
  UNSOLD: { label: 'Phiên không bán được', tone: 'alert' },
  WITHDRAWN: { label: 'Đã rút yêu cầu', tone: 'mute' },
  REJECTED: { label: 'Không được nhận ký gửi', tone: 'alert' },
}
