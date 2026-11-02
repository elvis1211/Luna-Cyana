package com.nexus.backend.auction.entity;

import com.nexus.backend.bid.entity.Bid;
import com.nexus.backend.product.entity.Product;
import java.math.BigDecimal;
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

    @Column(name = "start_price", nullable = false, precision = 18, scale = 2)
    private BigDecimal startPrice;

    @Column(name = "spot_price", precision = 18, scale = 2)
    private BigDecimal spotPrice;

    @Column(name = "reserve_price", precision = 18, scale = 2)
    private BigDecimal reservePrice;

    @Column(name = "extended_bidding", nullable = false)
    private Boolean extendedBidding = true;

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

    /** Lý do Staff từ chối — chỉ có khi status = REJECTED. */
    @Column(name = "reject_reason", columnDefinition = "TEXT")
    private String rejectReason;

    /** Staff/Admin đã duyệt hoặc từ chối lần gần nhất. */
    @Column(name = "reviewed_by")
    private Long reviewedBy;

    @Column(name = "reviewed_at")
    private OffsetDateTime reviewedAt;

    /** Bản nháp, phiên đang chờ duyệt và phiên bị từ chối không hiển thị cho người mua. */
    public boolean isHiddenFromBuyers() {
        return "DRAFT".equals(status) || "PENDING_REVIEW".equals(status) || "REJECTED".equals(status);
    }
}
