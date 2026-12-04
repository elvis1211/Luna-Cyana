// /auth/me trả user_id dạng số (7) còn các API task trả "USR-007": so theo phần số để nhận đúng "của tôi"
export const userIdNum = (v: unknown): number => Number(String(v ?? '').replace(/\D/g, '')) || -1

/** Hai mã người dùng có phải cùng một người không (chấp nhận 7, "7", "USR-007") */
export const sameUser = (a: unknown, b: unknown): boolean => a != null && b != null && userIdNum(a) === userIdNum(b) && userIdNum(a) > 0

/**
 * Task đang do Staff khác giữ. Admin phân chia task nên Staff chỉ thấy task chưa ai nhận và task của mình;
 * các danh sách dùng hàm này để ẩn việc đồng nghiệp đang làm.
 */
export const heldByColleague = (task: { status: string; assignee_id?: unknown } | null | undefined, me: unknown): boolean =>
  !!task && task.status === 'IN_PROGRESS' && !sameUser(task.assignee_id, me)
