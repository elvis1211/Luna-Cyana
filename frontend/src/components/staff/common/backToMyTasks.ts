// Sau khi Staff làm xong một task (hoặc xuất bản phiên), console tự chuyển về hàng đợi task của chính người đó sau 2 giây.
// Trang chỉ cần gọi backToMyTasks(...) khi thao tác thành công; ConsoleLayout hiện thông báo đếm ngược (có nút ở lại) rồi chuyển trang.
import { STAFF_REVIEW_PATH } from '../../../utils/staffPaths'

export const BACK_TO_MY_TASKS = 'nexus:staff-back-to-my-tasks'
/** Thời gian chờ trước khi chuyển trang */
export const BACK_DELAY_MS = 2000

/** Hàng đợi task "Của tôi" (các nhóm trừ REVIEW) */
export const MY_TASKS_PATH = '/staff/tasks?scope=MINE'
/** REVIEW có hàng đợi riêng: mục "Đang xử lý" là các yêu cầu mình đang giữ */
export const MY_REVIEW_TASKS_PATH = `${STAFF_REVIEW_PATH}?status=IN_PROGRESS`

export interface BackToMyTasksDetail {
  /** Thông báo kết quả hiện trong lúc chờ */
  message: string
  path: string
}

/** message: kết quả vừa làm (vd "Đã nhập kho INB-001"); path mặc định theo khu vực đang đứng */
export function backToMyTasks(message: string, path?: string) {
  const target = path ?? (window.location.pathname.startsWith(STAFF_REVIEW_PATH) ? MY_REVIEW_TASKS_PATH : MY_TASKS_PATH)
  window.dispatchEvent(new CustomEvent<BackToMyTasksDetail>(BACK_TO_MY_TASKS, { detail: { message, path: target } }))
}
