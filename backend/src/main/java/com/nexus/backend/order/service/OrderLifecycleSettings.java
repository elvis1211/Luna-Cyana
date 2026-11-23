package com.nexus.backend.order.service;

import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Mốc thời gian và điểm phạt của đơn Mua trên sàn (đặc tả v0.8 mục 4.3, 4.5, 8.3; BR-FP-01, BR-SEL-01, BR-SHIP-01, BR-COD-01).
 * Mọi mốc tính từ lúc Buyer đặt đơn. Đặt trong cấu hình để Admin điều chỉnh, không ghi cứng.
 */
@Component
public class OrderLifecycleSettings {

    /** Seller xác nhận hoặc từ chối trong khoảng này; quá hạn thì đơn tự xác nhận */
    @Value("${app.order.direct-sale.confirm-within:1h}")
    public Duration confirmWithin;
    /** Seller huỷ không bị trừ điểm nếu GHN chưa lấy hàng */
    @Value("${app.order.direct-sale.free-cancel-within:24h}")
    public Duration freeCancelWithin;
    /** Hết quyền huỷ của Seller; cũng là mốc cảnh báo khi chưa tạo vận đơn */
    @Value("${app.order.direct-sale.cancel-deadline:48h}")
    public Duration cancelDeadline;
    /** Chưa có vận đơn tới mốc này thì hệ thống huỷ đơn và trừ điểm Seller */
    @Value("${app.order.direct-sale.auto-cancel-after:72h}")
    public Duration autoCancelAfter;
    /** Đã tạo vận đơn mà GHN chưa lấy hàng sau khoảng này thì chuyển Staff xử lý (không phạt Seller) */
    @Value("${app.order.direct-sale.pickup-delay-after:4d}")
    public Duration pickupDelayAfter;
    /** Hết cửa sổ Return thì đơn hoàn tất */
    @Value("${app.order.direct-sale.complete-after:7d}")
    public Duration completeAfter;
    @Value("${app.order.direct-sale.penalty.late-cancel:10}")
    public int penaltyLateCancel;
    @Value("${app.order.direct-sale.penalty.no-waybill:20}")
    public int penaltyNoWaybill;
    @Value("${app.order.direct-sale.penalty.cod-refusal:10}")
    public int penaltyCodRefusal;
}
