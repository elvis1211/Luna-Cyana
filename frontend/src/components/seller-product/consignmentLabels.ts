// Nhãn hiển thị cho dịch vụ ký gửi
import type { ConsignmentServiceType, ConsignmentStatus } from '../../types/consignment'
import { chipCoral, chipCyan, chipLight, chipMuted } from '../staff/reviewStyles'

export const SERVICE_LABEL: Record<ConsignmentServiceType, string> = {
  ONLINE: 'Ký gửi Online',
  PREMIUM: 'Ký gửi Premium',
}

export const SERVICE_DESC: Record<ConsignmentServiceType, string> = {
  ONLINE: 'Bạn tự giữ hàng. Bộ phận đấu giá dùng ảnh và hồ sơ đã duyệt để định giá và lập phiên; bạn tự giao hàng khi có người thắng.',
  PREMIUM: 'Sau khi trả phí, bạn gửi hàng về kho Akatsuki. Kho xác nhận nhận hàng, chụp ảnh chuyên nghiệp và giao hàng thay bạn.',
}

export const CONSIGNMENT_STATUS: Record<ConsignmentStatus, { label: string; cls: string }> = {
  SUBMITTED: { label: 'Chờ bộ phận đấu giá xem xét', cls: chipLight },
  PROPOSED: { label: 'Có đề xuất mới', cls: chipCyan },
  REVISION_REQUESTED: { label: 'Đang xem lại đề xuất', cls: chipLight },
  ACCEPTED: { label: 'Chờ thanh toán phí', cls: chipCyan },
  FEE_PAID: { label: 'Đã trả phí · chờ lên lịch', cls: chipLight },
  INBOUND_CREATED: { label: 'Chờ gửi hàng về kho', cls: chipCyan },
  RECEIVED: { label: 'Kho đã nhận hàng · chờ lên lịch', cls: chipLight },
  DISCREPANCY: { label: 'Hàng có sai khác', cls: chipCoral },
  SCHEDULED: { label: 'Đã lên lịch phiên', cls: chipCyan },
  UNSOLD: { label: 'Phiên không bán được', cls: chipCoral },
  WITHDRAWN: { label: 'Đã rút yêu cầu', cls: chipMuted },
}
