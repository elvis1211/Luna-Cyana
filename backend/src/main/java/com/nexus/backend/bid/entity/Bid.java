package com.nexus.backend.bid.entity;

import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.user.entity.User;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.DynamicInsert;

/** Bảng trading.bid */
@Entity
@Table(name = "bid", schema = "trading")
@DynamicInsert
@Getter
@Setter
@NoArgsConstructor
public class Bid {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "bid_id")
    private Long bidId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "auction_id", nullable = false)
    private Auction auction;

    @Column(name = "bid_amount", nullable = false, precision = 18, scale = 2)
    private BigDecimal bidAmount;

    @Column(name = "bid_time", nullable = false)
    private OffsetDateTime bidTime;

    @Column(name = "status", nullable = false, length = 30)
    private String status;

    /** true nếu bid do AutoBidEngine đặt thay người dùng. */
    @Column(name = "is_auto_bid", nullable = false)
    private boolean autoBid;

    /** Khoá chống gửi trùng do client gửi kèm khi đặt giá thủ công. */
    @Column(name = "idempotency_key", length = 100)
    private String idempotencyKey;
}
