package com.nexus.backend.cart.service;

import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.cart.repository.AuctionForfeitureRepository;
import com.nexus.backend.cart.repository.CartRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.reputation.ReputationRole;
import com.nexus.backend.reputation.ReputationService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** One settlement per auction; scheduler and voluntary decline share all financial/reputation/audit effects. */
@Service
@Transactional
public class AuctionForfeitureService {
    public static final String AUDIT_ACTION = "DEPOSIT_FORFEITED";
    private final AuctionForfeitureRepository repository;
    private final CartRepository carts;
    private final ReputationService reputation;
    private final AuditService audit;
    private final long paymentHours;
    private final BigDecimal sellerPercent;
    private final int penalty;

    public AuctionForfeitureService(AuctionForfeitureRepository repository, CartRepository carts,
            ReputationService reputation, AuditService audit,
            @Value("${app.cart.payment-window-hours:24}") long paymentHours,
            @Value("${app.cart.forfeiture.seller-share-percent:70}") BigDecimal sellerPercent,
            @Value("${app.cart.forfeiture.penalty-points:20}") int penalty) {
        if (paymentHours < 1 || sellerPercent == null || sellerPercent.signum()<0
                || sellerPercent.compareTo(new BigDecimal("100"))>0 || sellerPercent.stripTrailingZeros().scale()>4 || penalty<1)
            throw new IllegalArgumentException("Invalid forfeiture configuration");
        this.repository=repository; this.carts=carts; this.reputation=reputation; this.audit=audit;
        this.paymentHours=paymentHours; this.sellerPercent=sellerPercent; this.penalty=penalty;
    }

    @Transactional(readOnly = true)
    public List<Long> overdueAuctionIds() { return repository.overdueAuctions(now().minusHours(paymentHours)); }

    /** Scheduler invokes this through the Spring proxy: each auction commits/rolls back independently. */
    public BigDecimal expire(long auction) { return forfeit(auction,null,true); }

    /** Joins the cart's transaction, so removing multiple selected lots remains all-or-nothing. */
    public BigDecimal decline(long buyer, long auction) { return forfeit(auction,buyer,false); }

    private BigDecimal forfeit(long auction, Long actor, boolean expiredOnly) {
        var initial = repository.winner(auction).orElse(null);
        if (initial == null || initial.user() == null || (actor != null && !actor.equals(initial.user()))) return BigDecimal.ZERO;
        long buyer = initial.user();
        // All checkout/IPN paths also start with the buyer. Never invert these locks.
        if (!carts.lockBuyer(buyer)) return BigDecimal.ZERO;
        carts.lockLot(auction);
        var lot = repository.winner(auction).orElse(null);
        OffsetDateTime now = now();
        if (lot == null || !Long.valueOf(buyer).equals(lot.user()) || !"ENDED".equals(lot.status())
                || lot.endTime().isAfter(now)
                // Chưa có hạn (chờ người bán bổ sung dữ liệu) thì không thể quá hạn
                || (expiredOnly && (lot.payFrom() == null || lot.payFrom().plusHours(paymentHours).isAfter(now)))
                || repository.alreadyForfeited(auction) || repository.paidOrPending(lot.product())
                // Hết hạn do sự cố thanh toán chưa được Finance xác minh là lỗi người mua: không tự phạt (đặc tả 6.6)
                || (expiredOnly && repository.paymentIssueUnresolved(auction))) return BigDecimal.ZERO;
        var deposit = carts.deposit(buyer,auction).orElse(null);
        if (deposit == null || !(expiredOnly ? "HELD".equals(deposit.status()) : Set.of("HELD","LOCKED").contains(deposit.status())))
            return BigDecimal.ZERO;
        long seller = repository.seller(lot.product());
        if (seller == buyer) throw new ApiException(HttpStatus.CONFLICT,"Winner cannot also be the auction seller");
        // Khoá ví người mua và ví người bán theo thứ tự user_id trước khi trừ cọc / cộng 70% cho người bán:
        // hai người vừa mua vừa bán chéo nhau bỏ lô cùng lúc không còn deadlock (mỗi bên giữ ví mình chờ ví bên kia)
        repository.lockWalletsInOrder(buyer, seller);
        var wallet = carts.walletForUpdate(buyer).orElseThrow(() -> new ApiException(HttpStatus.CONFLICT,"Buyer wallet is missing; contact support"));
        if (deposit.amount().signum()<0 || wallet.held().compareTo(deposit.amount())<0)
            throw new ApiException(HttpStatus.CONFLICT,"Held deposit balance is inconsistent. Contact support");
        BigDecimal sellerShare = deposit.amount().multiply(sellerPercent).movePointLeft(2).setScale(2,RoundingMode.HALF_UP);
        BigDecimal platformShare = deposit.amount().subtract(sellerShare);
        String reason = expiredOnly ? "PAYMENT_TIMEOUT" : "BUYER_DECLINED";
        repository.record(lot,buyer,seller,deposit,wallet,sellerPercent,penalty,reason,sellerShare,platformShare);
        String publicAuction = PublicId.format(PublicId.AUCTION,auction);
        reputation.changeScore(buyer,ReputationRole.BUYER,-penalty,"Winner did not complete payment",
                "AUCTION",publicAuction,"auction-forfeiture:"+auction);
        audit.record(buyer,AUDIT_ACTION,"AUCTION",publicAuction,reason,null,
                Map.of("deposit_status",deposit.status(),"amount",deposit.amount()),
                Map.of("deposit_status","FORFEITED","settlement_status","NOT_COMPLETED","seller_id",seller,
                        "seller_share",sellerShare,"platform_share",platformShare,"penalty_points",penalty,
                        "triggered_by",expiredOnly?"SYSTEM":"BUYER","allocation_status","SELLER_CREDITED"));
        return deposit.amount();
    }

    private static OffsetDateTime now() { return OffsetDateTime.now(ZoneOffset.UTC); }
}
