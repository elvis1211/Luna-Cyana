// Lọc nhiều danh mục trên trang Mua trên sàn: URL ?danh-muc=CAT-001,CAT-003, API categoryId cùng dạng
/** Đọc danh sách mã danh mục từ tham số URL (bỏ trùng, bỏ rỗng) */
export const parseCategories = (raw: string | null): string[] =>
  [...new Set((raw ?? '').split(',').map((s) => s.trim()).filter(Boolean))]

/** Bật/tắt một danh mục; trả về giá trị cho URL (null = Tất cả) */
export function toggleCategory(selected: string[], id: string): string | null {
  const next = selected.includes(id) ? selected.filter((c) => c !== id) : [...selected, id]
  return next.length ? next.join(',') : null
}
