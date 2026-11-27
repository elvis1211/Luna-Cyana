package com.nexus.backend.auction.entity;

import com.nexus.backend.bid.entity.Bid;
import com.nexus.backend.product.entity.Product;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.DynamicInsert;

/** Bảng auction.auction */
@Entity
@Table(name = "auction", schema = "auction")
@DynamicInsert
@Getter
@Setter
@NoArgsConstructor
public class Auction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "auction_id")
    private Long auctionId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @Column(name = "start_time", nullable = false)
    private OffsetDateTime startTime;

    @Column(name = "end_time", nullable = false)
    private OffsetDateTime endTime;

    @Column(name = "bid_increment", nullable = false, precision = 18, scale = 2)
    private BigDecimal bidIncrement;

    /** Null for legacy auctions; percentage points (5 means 5%). */
    @Column(name = "bid_increment_percent", precision = 16, scale = 10)
    private BigDecimal bidIncrementPercent;

    @Column(name = "start_price", nullable = false, precision = 18, scale = 2)
    private BigDecimal startPrice;

    @Column(name = "spot_price", precision = 18, scale = 2)
    private BigDecimal spotPrice;

    @Column(name = "reserve_price", precision = 18, scale = 2)
    private BigDecimal reservePrice;

    @Column(name = "extended_bidding", nullable = false)
    private Boolean extendedBidding = true;

    /** PREMIUM: hàng ký gửi đã về kho Luna Cyana và được kiểm tra; ONLINE hoặc null: Seller tự giữ hàng */
    @Column(name = "service_type", length = 10)
    private String serviceType;

    /** Phiên Premium (hàng lưu kho Luna Cyana) */
    public boolean isPremium() {
        return "PREMIUM".equals(serviceType);
    }

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "status", nullable = false, length = 30)
    private String status;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    /** Lần gần nhất seller gửi phiên cho Staff duyệt (tạo mới hoặc gửi lại); null khi chưa từng gửi. Hàng chờ duyệt xếp theo cột này. */
    @Column(name = "submitted_at")
    private OffsetDateTime submittedAt;

    /** Người thắng (user_id) — chỉ có sau khi phiên được chốt và có ít nhất 1 bid hợp lệ. */
    @Column(name = "winner_id")
    private Long winnerId;

    /** Giá búa = bid cao nhất lúc chốt phiên. */
    @Column(name = "hammer_price", precision = 18, scale = 2)
    private BigDecimal hammerPrice;

    /** Thời điểm scheduler chốt phiên. */
    @Column(name = "closed_at")
    private OffsetDateTime closedAt;

    /** Payment obligation resolution; separate from the auction's ENDED state and immutable winner. */
    @Column(name = "settlement_status", length = 30)
    private String settlementStatus;

    /** Lý do Staff từ chối — chỉ có khi status = REJECTED. */
    @Column(name = "reject_reason", columnDefinition = "TEXT")
    private String rejectReason;

    /** Staff/Admin đã duyệt hoặc từ chối lần gần nhất. */
    @Column(name = "reviewed_by")
    private Long reviewedBy;

    @Column(name = "reviewed_at")
    private OffsetDateTime reviewedAt;

    /** Lý do huỷ — bắt buộc khi status = CANCELLED qua API huỷ (V24, GAP-AUC-05). */
    @Column(name = "cancel_reason", columnDefinition = "TEXT")
    private String cancelReason;

    /** Bằng chứng huỷ: mảng URL dạng JSON (JSONB), null nếu không gửi. */
    @org.hibernate.annotations.ColumnTransformer(write = "?::jsonb")
    @Column(name = "cancel_evidence", columnDefinition = "jsonb")
    private String cancelEvidence;

    @Column(name = "cancelled_by")
    private Long cancelledBy;

    @Column(name = "cancelled_at")
    private OffsetDateTime cancelledAt;

    /** Số lần phiên đã được gia hạn anti-sniping. */
    @Column(name = "extension_count", nullable = false)
    private int extensionCount;

    /** Phiên được chốt bằng Mua ngay (V33, SCRUM-548). */
    @Column(name = "closed_by_buy_now", nullable = false)
    private boolean closedByBuyNow;

    /** Idempotency-Key của lần Mua ngay đã chốt phiên, để gửi lại cùng key trả lại kết quả cũ. */
    @Column(name = "buy_now_idempotency_key", length = 100)
    private String buyNowIdempotencyKey;

    /** V64: người thắng chưa bị tính giờ thanh toán vì người bán còn thiếu dữ liệu (số đo đóng gói). */
    @Column(name = "awaiting_seller_data", nullable = false)
    private boolean awaitingSellerData;

    /** V64: lúc bắt đầu tính giờ thanh toán; null = tính từ end_time (phiên cũ, sản phẩm đủ dữ liệu ngay khi chốt). */
    @Column(name = "payment_clock_at")
    private OffsetDateTime paymentClockAt;

    /** Mốc bắt đầu tính hạn thanh toán của người thắng; null khi đang chờ người bán bổ sung dữ liệu. */
    public OffsetDateTime paymentClockStart() {
        return awaitingSellerData ? null : paymentClockAt != null ? paymentClockAt : endTime;
    }

    /** Snapshot at purchase: replay must not recompute this after CLEARED/FORFEITED. */
    @Column(name = "buy_now_deposit_applied", nullable = false, precision = 18, scale = 2)
    private BigDecimal buyNowDepositApplied = BigDecimal.ZERO;

    /**
     * Anti-sniping uses configured durations, without a flag or extension limit.
     *
     * @return true nếu phiên vừa được gia hạn
     */
    public boolean extendIfSniping(OffsetDateTime bidTime, Duration window, Duration extension) {
        if (!bidTime.isBefore(endTime) || Duration.between(bidTime, endTime).compareTo(window) > 0) {
            return false;
        }
        endTime = endTime.plus(extension);
        extensionCount++;
        return true;
    }

    /** Bản nháp, phiên đang chờ duyệt và phiên bị từ chối không hiển thị cho người mua. */
    public boolean isHiddenFromBuyers() {
        return "DRAFT".equals(status) || "PENDING_REVIEW".equals(status) || "REJECTED".equals(status);
    }
}
