// Nhãn hiển thị cho dịch vụ ký gửi
import type { ConsignmentServiceType, ConsignmentStatus } from '../../types/consignment'
import type { PillTone } from '../buyer/BuyerUi'

export const SERVICE_LABEL: Record<ConsignmentServiceType, string> = {
  ONLINE: 'Ký gửi Online',
  PREMIUM: 'Ký gửi Premium',
}

export const SERVICE_DESC: Record<ConsignmentServiceType, string> = {
  ONLINE: 'Bạn tự giữ hàng. Bộ phận đấu giá dùng ảnh và hồ sơ đã duyệt để định giá và lập phiên; bạn gửi hàng qua GHN sau khi người thắng thanh toán đủ. Phí: 99.000 / 199.000 / 299.000 đ theo giá trị thị trường. Rút sau khi đã trả phí (trước khi xếp lịch): giữ 20% phí, hoàn 80% vào ví.',
  PREMIUM: 'Sau khi trả phí, bạn gửi hàng về kho Luna Cyana. Kho nhận hàng, chụp ảnh xác nhận, kiểm tra theo checklist; bộ phận đấu giá đối chiếu với hồ sơ rồi mới xếp lịch, và kho giao hàng thay bạn. Phí: 299.000 / 499.000 / 999.000 đ theo giá trị thị trường. Rút khi hàng chưa tới kho: hoàn 100%; đã tới kho: giữ 20% phí kiểm định, hoàn 80% (bạn chịu phí ship trả hàng).',
}

export const CONSIGNMENT_STATUS: Record<ConsignmentStatus, { label: string; tone: PillTone }> = {
  SUBMITTED: { label: 'Chờ thẩm định', tone: 'warn' },
  PROPOSED: { label: 'Đã gửi báo giá', tone: 'cyan' },
  REVISION_REQUESTED: { label: 'Đang xem xét lại giá sàn', tone: 'warn' },
  ACCEPTED: { label: 'Chờ thanh toán phí', tone: 'cyan' },
  FEE_PAID: { label: 'Đã trả phí · chờ lên lịch', tone: 'warn' },
  INBOUND_CREATED: { label: 'Chờ gửi hàng / đang về kho', tone: 'cyan' },
  RECEIVED: { label: 'Đã nhận kho · đang kiểm tra', tone: 'warn' },
  DISCREPANCY: { label: 'Hàng có sai khác', tone: 'alert' },
  VERIFIED: { label: 'Đã kiểm tra hàng · chờ xếp lịch', tone: 'ok' },
  SCHEDULED: { label: 'Đã xếp lịch phiên', tone: 'ok' },
  UNSOLD: { label: 'Không đạt giá sàn bảo lưu', tone: 'alert' },
  NOT_COMPLETED: { label: 'Người thắng không thanh toán', tone: 'alert' },
  CLOSED: { label: 'Đã đóng (không tái đấu giá)', tone: 'mute' },
  WITHDRAWN: { label: 'Đã rút yêu cầu', tone: 'mute' },
  REJECTED: { label: 'Không được nhận ký gửi', tone: 'alert' },
}
