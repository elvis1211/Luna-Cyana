package com.nexus.backend.auctiondeposit.entity;

import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.user.entity.User;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.DynamicInsert;

/** Bảng auction.auction_deposit */
@Entity
@Table(name = "auction_deposit", schema = "auction")
@DynamicInsert
@Getter
@Setter
@NoArgsConstructor
public class AuctionDeposit {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "deposit_id")
    private Long depositId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "auction_id", nullable = false)
    private Auction auction;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "required_amount", nullable = false, precision = 18, scale = 2)
    private BigDecimal requiredAmount;

    @Column(name = "status", nullable = false, length = 30)
    private String status;

    @Column(name = "paid_at")
    private OffsetDateTime paidAt;

    @Column(name = "refunded_at")
    private OffsetDateTime refundedAt;
}
