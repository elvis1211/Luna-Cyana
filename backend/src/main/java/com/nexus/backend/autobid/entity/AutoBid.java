package com.nexus.backend.autobid.entity;

import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.bid.entity.Bid;
import com.nexus.backend.user.entity.User;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.DynamicInsert;

/** Bảng trading.auto_bid — cấu hình auto-bid (proxy bidding), mỗi (user, auction) tối đa 1 dòng. */
@Entity
@Table(name = "auto_bid", schema = "trading")
@DynamicInsert
@Getter
@Setter
@NoArgsConstructor
public class AutoBid {

    public static final String ACTIVE = "ACTIVE";
    public static final String LIMIT_EXCEEDED = "LIMIT_EXCEEDED";
    public static final String DEACTIVATED = "DEACTIVATED";
    public static final String ENDED = "ENDED";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "auto_bid_id")
    private Long autoBidId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "auction_id", nullable = false)
    private Auction auction;

    /** Trần giá: auto-bid không bao giờ đặt quá số này. */
    @Column(name = "max_bid_amount", nullable = false, precision = 18, scale = 2)
    private BigDecimal maxBidAmount;

    /** Mỗi lần tự đặt giá sẽ cộng thêm bước này vào giá hiện tại. */
    @Column(name = "bid_increment", nullable = false, precision = 18, scale = 2)
    private BigDecimal bidIncrement;

    @Column(name = "status", nullable = false, length = 30)
    private String status;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    public boolean isActive() {
        return ACTIVE.equals(status);
    }
}
