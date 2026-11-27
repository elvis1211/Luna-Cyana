// Danh mục permission (mã theo V23__staff_groups_permissions.sql và API_LIST v0.6 S-01) và mô tả nghiệp vụ từng nhóm.
import type { GroupPolicy, GroupPolicyUpdate, PolicyGroup } from '../../types/permission'
import type { StaffGroupCode } from '../../types/user'

export type PermissionSection = 'QUEUE' | 'LOOKUP' | 'ADMIN'

export interface PermissionDef {
  code: string
  label: string
  description: string
  section: PermissionSection
  /** Nhóm được phép có quyền này; quyền của nhóm khác hiện khoá để giữ ranh giới nghiệp vụ */
  owners: StaffGroupCode[] | 'ALL'
  /** Thao tác bắt buộc nhập lý do (và bằng chứng nếu có) khi thực hiện */
  requiresReason?: string
}

const ALL = 'ALL' as const

export const PERMISSIONS: PermissionDef[] = [
  { code: 'TASK.VIEW', label: 'Xem hàng đợi chung (FIFO)', description: 'Danh sách việc chờ của nhóm, việc gửi trước được xử lý trước.', section: 'QUEUE', owners: ALL },
  { code: 'TASK.CLAIM', label: 'Nhận xử lý (Claim task)', description: 'Giữ độc quyền một việc vào phiên làm việc cá nhân.', section: 'QUEUE', owners: ALL },
  { code: 'PRODUCT.REVIEW', label: 'Mở hồ sơ kiểm duyệt', description: 'Xem chi tiết hồ sơ sản phẩm Seller gửi vào kho.', section: 'QUEUE', owners: ['REVIEW'] },
  { code: 'PRODUCT.APPROVE', label: 'Phê duyệt sản phẩm', description: 'Xác nhận thông tin hợp lệ để chuyển sản phẩm vào kho Seller.', section: 'QUEUE', owners: ['REVIEW'] },
  { code: 'PRODUCT.REJECT', label: 'Không đạt yêu cầu (Reject)', description: 'Trả hồ sơ kèm giải trình chi tiết gửi đến Seller và lưu audit.', section: 'QUEUE', owners: ['REVIEW'], requiresReason: 'Bắt buộc phản hồi lý do' },
  { code: 'AUCTION.REVIEW', label: 'Xem hàng đợi duyệt phiên', description: 'Danh sách phiên đấu giá chờ duyệt.', section: 'QUEUE', owners: ['AUCTION'] },
  { code: 'CONSIGNMENT.PROPOSE', label: 'Lập đề xuất giá ký gửi', description: 'Đề xuất giá khởi điểm, giá sàn và giá mua ngay.', section: 'QUEUE', owners: ['AUCTION'] },
  { code: 'AUCTION.SETUP', label: 'Thiết lập phiên', description: 'Cấu hình bước giá, tiền cọc và thời lượng phiên.', section: 'QUEUE', owners: ['AUCTION'] },
  { code: 'AUCTION.SCHEDULE', label: 'Lên lịch phiên', description: 'Đặt thời điểm mở và đóng phiên.', section: 'QUEUE', owners: ['AUCTION'] },
  { code: 'AUCTION.APPROVE', label: 'Duyệt phiên đấu giá', description: 'Chuyển phiên chờ duyệt sang đã lên lịch.', section: 'QUEUE', owners: ['AUCTION'] },
  { code: 'AUCTION.REJECT', label: 'Từ chối phiên', description: 'Trả phiên về cho Seller kèm lý do.', section: 'QUEUE', owners: ['AUCTION'], requiresReason: 'Bắt buộc lý do' },
  { code: 'AUCTION.CANCEL', label: 'Huỷ phiên vi phạm', description: 'Dừng phiên đang chạy khi phát hiện vi phạm.', section: 'QUEUE', owners: ['AUCTION'], requiresReason: 'Bắt buộc lý do + bằng chứng' },
  { code: 'INBOUND.RECEIVE', label: 'Nhận hàng nhập kho', description: 'Kiểm đếm, niêm phong và ghi nhận lệch hàng.', section: 'QUEUE', owners: ['OPERATIONS'] },
  { code: 'OUTBOUND.DISPATCH', label: 'Xuất kho & bàn giao', description: 'Đóng gói và bàn giao cho đơn vị vận chuyển.', section: 'QUEUE', owners: ['OPERATIONS'] },
  { code: 'PAYOUT.APPROVE', label: 'Duyệt giải ngân', description: 'Đề xuất và phê duyệt khoản tiền trả cho người bán.', section: 'QUEUE', owners: ['FINANCE'] },
  { code: 'COMPLAINT.HANDLE', label: 'Xử lý khiếu nại', description: 'Đưa ra kết luận cho khiếu nại, trả hàng.', section: 'QUEUE', owners: ['SUPPORT'], requiresReason: 'Bắt buộc kết luận' },

  { code: 'CONSIGNMENT.VIEW', label: 'Xem hồ sơ ký gửi', description: 'Tra cứu yêu cầu ký gửi và đề xuất giá.', section: 'LOOKUP', owners: ['AUCTION'] },
  { code: 'AUCTION.VIEW', label: 'Xem phiên đấu giá', description: 'Tra cứu phiên, lượt đặt giá và người thắng.', section: 'LOOKUP', owners: ['AUCTION', 'SUPPORT'] },
  { code: 'INBOUND.VIEW', label: 'Xem đơn nhập kho', description: 'Theo dõi kiện đang về kho.', section: 'LOOKUP', owners: ['OPERATIONS'] },
  { code: 'OUTBOUND.VIEW', label: 'Xem lịch xuất kho', description: 'Theo dõi kiện chờ bàn giao.', section: 'LOOKUP', owners: ['OPERATIONS'] },
  { code: 'PAYOUT.VIEW', label: 'Xem khoản giải ngân', description: 'Tra cứu khoản chờ duyệt, đang giữ và đã trả.', section: 'LOOKUP', owners: ['FINANCE'] },
  { code: 'USER.VIEW', label: 'Xem hồ sơ người dùng', description: 'Thông tin liên hệ để hỗ trợ khách hàng.', section: 'LOOKUP', owners: ['SUPPORT'] },
  { code: 'ORDER.VIEW', label: 'Xem đơn hàng', description: 'Tra cứu đơn và trạng thái thanh toán.', section: 'LOOKUP', owners: ['SUPPORT'] },
  { code: 'SHIPPING.VIEW_SHIPMENT', label: 'Xem vận đơn', description: 'Theo dõi hành trình giao hàng.', section: 'LOOKUP', owners: ['SUPPORT'] },
  { code: 'REPUTATION.VIEW', label: 'Xem điểm uy tín', description: 'Lịch sử đánh giá của người dùng.', section: 'LOOKUP', owners: ['SUPPORT'] },
  { code: 'REPUTATION.PENALTY.VIEW', label: 'Xem lịch sử xử phạt', description: 'Các lần trừ điểm, khoá tính năng.', section: 'LOOKUP', owners: ['SUPPORT'] },
  { code: 'COMPLAINT.VIEW', label: 'Xem khiếu nại', description: 'Danh sách khiếu nại, trả hàng.', section: 'LOOKUP', owners: ['SUPPORT'] },
  { code: 'REPORT.REVENUE.VIEW', label: 'Xuất báo cáo doanh thu toàn sàn', description: 'Số liệu luân chuyển tiền, tiền cọc và tiền đang giữ chờ giải ngân.', section: 'LOOKUP', owners: ['FINANCE'] },

  { code: 'TASK.REASSIGN', label: 'Giao lại / thu hồi task', description: 'Điều phối việc giữa nhân viên cùng nhóm.', section: 'ADMIN', owners: [] },
  { code: 'STAFF_GROUP.MANAGE', label: 'Quản lý nhóm Staff', description: 'Đổi nhóm, khoá tài khoản nhân viên.', section: 'ADMIN', owners: [] },
  { code: 'AUDIT_LOG.VIEW', label: 'Tra cứu nhật ký audit', description: 'Xem ai đã làm gì, lúc nào.', section: 'ADMIN', owners: [] },
]

export const PERMISSION_BY_CODE = Object.fromEntries(PERMISSIONS.map((p) => [p.code, p])) as Record<string, PermissionDef>

export const ownsPermission = (group: PolicyGroup, p: PermissionDef) => group === 'ADMIN' || p.owners === 'ALL' || p.owners.includes(group)

export const POLICY_ORDER: PolicyGroup[] = ['ADMIN', 'SUPPORT', 'REVIEW', 'AUCTION', 'OPERATIONS', 'FINANCE']

export const POLICY_META: Record<PolicyGroup, { name: string; short: string; icon: string; tagline: string; level: string; duty: string; forbidden: string }> = {
  ADMIN: {
    name: 'Quản trị viên',
    short: 'Toàn quyền',
    icon: 'admin_panel_settings',
    tagline: 'Cấp root · Bảo mật hạ tầng',
    level: 'Cấp quản trị',
    duty: 'Toàn bộ quyền hệ thống: quản lý nhóm Staff, điều phối task và tra cứu audit.',
    forbidden: 'không nhận (claim) task của nhóm, chỉ giao lại hoặc thu hồi',
  },
  SUPPORT: {
    name: 'CSKH',
    short: 'SUPPORT',
    icon: 'support_agent',
    tagline: 'Trợ giúp, khiếu nại & tranh chấp',
    level: 'Cấp tác nghiệp 1',
    duty: 'Tiếp nhận yêu cầu, khiếu nại và tranh chấp; chỉ xem dữ liệu cần để hỗ trợ khách hàng.',
    forbidden: 'không duyệt sản phẩm, không thao tác phiên đấu giá, không duyệt giải ngân (payout)',
  },
  REVIEW: {
    name: 'Kiểm duyệt',
    short: 'REVIEW',
    icon: 'fact_check',
    tagline: 'Kiểm tra thông tin & pháp lý sản phẩm',
    level: 'Cấp tác nghiệp 2',
    duty: 'Kiểm duyệt thông tin sản phẩm thêm mới và chỉnh sửa trước khi vào kho Seller.',
    forbidden: 'không định giá, không nhập kho vật lý, không duyệt giải ngân (payout)',
  },
  AUCTION: {
    name: 'Đấu giá',
    short: 'AUCTION',
    icon: 'gavel',
    tagline: 'Giám sát phiên & định mức khởi điểm',
    level: 'Cấp tác nghiệp 2',
    duty: 'Định giá ký gửi, thiết lập, lên lịch và giám sát phiên đấu giá theo thời gian thực.',
    forbidden: 'không duyệt sản phẩm vào kho, không nhập / xuất kho, không duyệt giải ngân (payout)',
  },
  OPERATIONS: {
    name: 'Vận hành / Kho',
    short: 'OPERATIONS',
    icon: 'warehouse',
    tagline: 'Niêm phong, bàn giao & GHN đối tác',
    level: 'Cấp tác nghiệp 1',
    duty: 'Nhận hàng nhập kho, kiểm đếm, niêm phong, xuất kho và bàn giao cho đơn vị vận chuyển.',
    forbidden: 'không duyệt sản phẩm, không định giá, không duyệt giải ngân (payout)',
  },
  FINANCE: {
    name: 'Tài chính',
    short: 'FINANCE',
    icon: 'account_balance',
    tagline: 'Đối soát, hoàn cọc & giải ngân',
    level: 'Cấp tác nghiệp 3',
    duty: 'Duyệt giải ngân cho người bán, đối soát COD và lập báo cáo doanh thu.',
    forbidden: 'không duyệt sản phẩm, không thao tác phiên đấu giá, không nhập / xuất kho',
  },
}

/** Quyền mặc định theo V23 (COMPLAINT.* của SUPPORT là quyền đề xuất cho xử lý khiếu nại) */
export function defaultPolicy(group: PolicyGroup): GroupPolicyUpdate {
  return {
    permissions: PERMISSIONS.filter((p) => (group === 'ADMIN' ? true : p.owners !== 'ALL' ? p.owners.includes(group) : true)).map((p) => p.code),
    scope: group === 'ADMIN' ? 'ALL' : 'ASSIGNED',
    warehouse: 'ALL',
    max_concurrent_tasks: null,
  }
}

/** Chỉ hàng REVIEW có lease 2 giờ (app.task.lease.REVIEW=2h) */
export const LEASE_HOURS: Partial<Record<PolicyGroup, number>> = { REVIEW: 2 }

/** Quyền đang bật thật sự của nhóm: Admin luôn đủ quyền; nhóm khác theo chính sách đã lưu (chưa tải thì theo mặc định V23) */
export function isGranted(group: PolicyGroup, policy: GroupPolicy | undefined, def: PermissionDef) {
  if (!ownsPermission(group, def)) return false
  if (group === 'ADMIN') return true
  const codes = policy?.permissions ?? defaultPolicy(group).permissions
  return codes.includes(def.code)
}
