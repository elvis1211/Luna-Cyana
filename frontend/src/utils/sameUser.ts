// /auth/me trả user_id dạng số (7) còn các API task trả "USR-007": so theo phần số để nhận đúng "của tôi"
export const userIdNum = (v: unknown): number => Number(String(v ?? '').replace(/\D/g, '')) || -1

/** Hai mã người dùng có phải cùng một người không (chấp nhận 7, "7", "USR-007") */
export const sameUser = (a: unknown, b: unknown): boolean => a != null && b != null && userIdNum(a) === userIdNum(b) && userIdNum(a) > 0
