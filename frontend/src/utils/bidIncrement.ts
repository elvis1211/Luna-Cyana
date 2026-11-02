const MINIMUM_INCREMENT = 10_000

/** Bước giá: 5% giá hiện tại, làm tròn còn 1 chữ số có nghĩa, tối thiểu 10.000đ (giống BidIncrements ở backend). */
export function bidIncrementFor(price: number): number {
  return Math.max(MINIMUM_INCREMENT, Number(((price * 5) / 100).toPrecision(1)))
}
