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

    /**
     * Biểu phí ký gửi cố định theo 3 tier giá trị thị trường thẩm định (BR-FEE-01, BR-FEE-03 v0.8), đã gồm thuế.
     * Để cấu hình được (OPEN-C: mức phí có thể đổi sau demo). Đề xuất lưu lại phí lúc gửi nên sửa biểu phí không đổi hồ sơ cũ.
     */
    @Value("${app.ops.consignment.tier.tier2-from:5000000}")
    public BigDecimal tier2From;
    @Value("${app.ops.consignment.tier.tier3-from:20000000}")
    public BigDecimal tier3From;
    @Value("${app.ops.consignment.fee.online.tier1:99000}")
    public BigDecimal feeOnlineTier1;
    @Value("${app.ops.consignment.fee.online.tier2:199000}")
    public BigDecimal feeOnlineTier2;
    @Value("${app.ops.consignment.fee.online.tier3:299000}")
    public BigDecimal feeOnlineTier3;
    @Value("${app.ops.consignment.fee.premium.tier1:299000}")
    public BigDecimal feePremiumTier1;
    @Value("${app.ops.consignment.fee.premium.tier2:499000}")
    public BigDecimal feePremiumTier2;
    @Value("${app.ops.consignment.fee.premium.tier3:999000}")
    public BigDecimal feePremiumTier3;
    /** Starting tối thiểu của một phiên (BR-AUC-01 v0.8) */
    @Value("${app.ops.auction.min-starting-price:100000}")
    public BigDecimal minStartingPrice;
    /** Phần phí ký gửi Online giữ lại khi Seller rút sau khi đã trả phí, chưa xếp lịch (mặc định 20%, hoàn 80%) */
    @Value("${app.ops.consignment.online-withdraw-retain-rate:0.20}")
    public BigDecimal onlineWithdrawRetainRate;
    /** Premium: hàng đã tới kho mà Seller rút / không tái đấu giá thì giữ phần này làm phí kiểm định (mục 5.5: 20%, hoàn 80%) */
    @Value("${app.ops.consignment.premium-inspection-retain-rate:0.20}")
    public BigDecimal premiumInspectionRetainRate;
    /** Auction kiểm tra hàng Premium trong số ngày làm việc này kể từ khi Operations nhận hàng (mục 5.4) */
    @Value("${app.ops.sla.premium-check-working-days:1}")
    public int premiumCheckWorkingDays;
    /** Điểm trừ Seller khi hàng Premium bị từ chối do sai khác nghiêm trọng / nghi giả (mục 5.6, 8.3) */
    @Value("${app.ops.consignment.premium-reject-penalty:30}")
    public int premiumRejectPenalty;
    /** Hoa hồng đấu giá trên giá chốt hoặc giá Mua ngay (BR-FEE-04 v0.8: 6%) */
    @Value("${app.ops.commission.auction:0.06}")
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
    /** Buyer phải gửi hàng trả trong thời gian này sau khi Support chấp nhận; quá hạn khiếu nại tự đóng (mục 7.2) */
    @Value("${app.ops.complaint.ship-back-window:7d}")
    public Duration shipBackWindow = Duration.ofDays(7);
    /** Phí cố định của mỗi đơn Mua trên sàn, giữ lại khi trả một phần (mục 4.6) */
    @Value("${app.order.direct-sale.platform-fee-fixed:3000}")
    public BigDecimal directFixedFee = new BigDecimal("3000");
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
    /**
     * Hàng trả về Seller: Buyer báo đã gửi mà quá thời gian này Seller chưa xác nhận đã nhận thì mở RETURN_REVIEW cho Support
     * (quyết định 28/11/2026: 48 giờ, đã gồm thời gian vận chuyển vì hệ thống không có tín hiệu GHN giao kiện trả)
     */
    @Value("${app.ops.return.seller-confirm-within:48h}")
    public Duration returnSellerConfirmWithin;
    /** Báo Staff trước khi task sắp quá hạn SLA (đặc tả v0.8 mục 9.4) */
    @Value("${app.ops.notification.sla-warning:2h}")
    public Duration slaWarning;
    /** Báo trước khi task sắp hết hạn giữ */
    @Value("${app.ops.notification.lease-warning:15m}")
    public Duration leaseWarning;
    /** Chỉ tiêu số kiện xử lý mỗi ngày của kho (dashboard OPERATIONS) */
    @Value("${app.ops.warehouse.daily-target:20}")
    public int warehouseDailyTarget;
    /** Sai số cho phép của bàn cân khi nhận kiện */
    @Value("${app.ops.inbound.weight-tolerance-kg:0.2}")
    public BigDecimal weightTolerance;
    /** Hủy phiên (mục 6.8, BR-STA-05): Reserve dưới ngưỡng Auction tự quyết, từ ngưỡng trở lên trình Admin duyệt */
    @Value("${app.ops.auction.cancel-admin-threshold:50000000}")
    public BigDecimal cancelAdminThreshold = new BigDecimal("50000000");

    /** Tier theo giá trị thị trường thẩm định: dưới 5 triệu, 5 đến dưới 20 triệu, từ 20 triệu (BR-FEE-01) */
    public String tierOf(BigDecimal marketValue) {
        if (marketValue.compareTo(tier3From) >= 0) {
            return "TIER_3";
        }
        if (marketValue.compareTo(tier2From) >= 0) {
            return "TIER_2";
        }
        return "TIER_1";
    }

    /** Phí ký gửi theo loại dịch vụ và tier (BR-FEE-03) */
    public BigDecimal serviceFee(String serviceType, String tier) {
        boolean premium = "PREMIUM".equals(serviceType);
        return switch (tier) {
            case "TIER_3" -> premium ? feePremiumTier3 : feeOnlineTier3;
            case "TIER_2" -> premium ? feePremiumTier2 : feeOnlineTier2;
            default -> premium ? feePremiumTier1 : feeOnlineTier1;
        };
    }
}
