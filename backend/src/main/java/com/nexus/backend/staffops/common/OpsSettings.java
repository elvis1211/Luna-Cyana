package com.nexus.backend.staffops.common;

import java.math.BigDecimal;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Tham số vận hành của SCRUM-553..558 (Sprint 5 mục 10–11: không hardcode, các điểm BA chưa chốt đọc từ cấu hình).
 * Mặc định ghi trong docs/STAFF_BACKEND_GAPS.md để BA xem lại.
 */
@Component
public class OpsSettings {

    /** Phí dịch vụ ký gửi (BR-FEE-03 chưa chốt biểu phí theo tier): mặc định 0 = chưa thu */
    @Value("${app.ops.consignment.fee.online:0}")
    public BigDecimal feeOnline;
    @Value("${app.ops.consignment.fee.premium:0}")
    public BigDecimal feePremium;
    /** Hoa hồng trên giá gõ búa khi bán thành công (hiện trong đề xuất ký gửi và giải ngân) */
    @Value("${app.ops.commission.auction:0.10}")
    public BigDecimal commissionAuction;
    /** Phí sàn của đơn bán trực tiếp */
    @Value("${app.ops.commission.direct-sale:0.06}")
    public BigDecimal commissionDirect;
    /** Hạn Seller phản hồi đề xuất ký gửi */
    @Value("${app.ops.consignment.respond-within:48h}")
    public Duration respondWithin;
    /** Số lô mục tiêu cho một phiên */
    @Value("${app.ops.session.lot-target:12}")
    public int lotTarget;
    /** Thời gian giữ tiền sau khi giao hàng trước khi được giải ngân */
    @Value("${app.ops.payout.hold-period:7d}")
    public Duration payoutHold;
    /** Cửa sổ khiếu nại tính từ lúc giao hàng */
    @Value("${app.ops.complaint.window:7d}")
    public Duration complaintWindow;
    /** SLA của task theo loại (sla_due_at = lúc mở + thời lượng) */
    @Value("${app.ops.sla.consignment:48h}")
    public Duration slaConsignment;
    @Value("${app.ops.sla.inbound:24h}")
    public Duration slaInbound;
    @Value("${app.ops.sla.outbound:24h}")
    public Duration slaOutbound;
    @Value("${app.ops.sla.payout:48h}")
    public Duration slaPayout;
    @Value("${app.ops.sla.support:24h}")
    public Duration slaSupport;
    /** Báo trước khi task sắp hết hạn giữ */
    @Value("${app.ops.notification.lease-warning:15m}")
    public Duration leaseWarning;
    /** Chỉ tiêu số kiện xử lý mỗi ngày của kho (dashboard OPERATIONS) */
    @Value("${app.ops.warehouse.daily-target:20}")
    public int warehouseDailyTarget;
    /** Sai số cho phép của bàn cân khi nhận kiện */
    @Value("${app.ops.inbound.weight-tolerance-kg:0.2}")
    public BigDecimal weightTolerance;

    /** Tier giá trị thị trường làm căn cứ phí (BR-FEE-01); ngưỡng chưa chốt nên chỉ dùng để hiển thị */
    public String tierOf(BigDecimal marketValue) {
        if (marketValue.compareTo(new BigDecimal("100000000")) >= 0) {
            return "TIER_3";
        }
        if (marketValue.compareTo(new BigDecimal("20000000")) >= 0) {
            return "TIER_2";
        }
        return "TIER_1";
    }

    public BigDecimal serviceFee(String serviceType) {
        return "PREMIUM".equals(serviceType) ? feePremium : feeOnline;
    }
}
