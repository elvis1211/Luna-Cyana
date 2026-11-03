/** Giá đặt / trần auto-bid quá chừng này lần giá hiện tại thì phải xác nhận thêm (khớp HighBidGuard ở backend) */
export const HIGH_BID_RATIO = 5

/** BE trả status này khi thiếu xác nhận, vd giá trên màn hình đã cũ nên FE chưa hỏi */
export const HIGH_BID_CONFIRM_STATUS = 428

export const needsHighBidConfirm = (amount: number, currentPrice: number) => amount > currentPrice * HIGH_BID_RATIO
