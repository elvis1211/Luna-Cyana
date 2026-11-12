/**
 * Bước giá tối thiểu (BR-BID-01): 5% giá khởi điểm, làm tròn LÊN —
 * dưới 10.000đ thì lên bội 1.000đ, từ 10.000đ trở lên thì lên bội 10.000đ.
 * Tính theo giá khởi điểm nên cố định suốt phiên.
 * Ví dụ: 100.000đ → 5.000đ; 500.000đ → 25.000đ → 30.000đ.
 */
export function bidIncrementFor(startingPrice: number): number {
  const raw = (startingPrice * 5) / 100
  const unit = raw < 10_000 ? 1_000 : 10_000
  return Math.max(unit, Math.ceil(raw / unit) * unit)
}

/** Mã lỗi backend khi bid ≥ giá Mua ngay: phải chuyển sang luồng xác nhận Mua ngay (BR-BID-03) */
export const BUY_NOW_CONFIRM_REQUIRED = 'BUY_NOW_CONFIRM_REQUIRED'
