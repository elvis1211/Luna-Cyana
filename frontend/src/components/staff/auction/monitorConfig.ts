// Danh mục dùng chung cho màn giám sát phiên
import type { CancelReasonCode } from '../../../types/staffAuction'

/** Lý do hủy phiên khẩn cấp trình Hội đồng */
export const CANCEL_REASONS: { value: CancelReasonCode; label: string }[] = [
  { value: 'PAYMENT_GATEWAY_DOWN', label: 'Sự cố ngắt kết nối cổng thanh toán quốc tế' },
  { value: 'PROVENANCE_DISPUTE', label: 'Phát hiện nghi vấn xuất xứ hiện vật' },
  { value: 'TECHNICAL_FAILURE', label: 'Sự cố kỹ thuật hệ thống đặt giá' },
  { value: 'LEGAL_ORDER', label: 'Yêu cầu từ cơ quan có thẩm quyền' },
  { value: 'OTHER', label: 'Lý do khác (giải trình với Hội đồng)' },
]
