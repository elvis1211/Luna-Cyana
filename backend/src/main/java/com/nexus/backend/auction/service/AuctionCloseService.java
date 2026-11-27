package com.nexus.backend.auction.service;

import com.nexus.backend.auction.event.AuctionChangedEvent;
import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.auctiondeposit.repository.AuctionDepositRepository;
import com.nexus.backend.autobid.repository.AutoBidRepository;
import com.nexus.backend.bid.repository.BidRepository;
import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.auctiondeposit.entity.AuctionDeposit;
import com.nexus.backend.bid.entity.Bid;
import com.nexus.backend.wallet.entity.Wallet;
import com.nexus.backend.wallet.entity.WalletTransaction;
import com.nexus.backend.wallet.repository.WalletRepository;
import com.nexus.backend.wallet.repository.WalletTransactionRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Chốt một phiên đấu giá đã hết giờ (mỗi auction một transaction riêng):
 *
 *  1. Khoá dòng auction, kiểm tra lại còn ACTIVE và thật sự đã quá end_time
 *     (anti-sniping có thể vừa gia hạn, hoặc luồng khác đã chốt/huỷ).
 *  2. Người thắng = bid VALID cao nhất; bằng giá thì bid đặt trước thắng (cùng quy tắc với AutoBidEngine).
 *  3. auction -> ENDED, lưu winner_id + hammer_price + closed_at.
 *  4. Auto-bid còn hiệu lực -> ENDED.
 *  5. Cọc LOCKED: người thắng -> HELD (giữ lại để cấn trừ khi thanh toán), người khác -> REFUNDED
 *     (trả tiền từ held_balance về balance và ghi wallet_transaction DEPOSIT_REFUND).
 *
 * Không đạt reserve (kể cả không có bid): UNSOLD, không winner/hammer, hoàn mọi cọc.
 * Reserve null (phiên cũ): giữ hành vi ENDED trước đây. Lỗi hoàn cọc rollback toàn bộ transaction.
 */
@Slf4j
@Service
public class AuctionCloseService {

    private static final String AUCTION_ACTIVE = "ACTIVE";
    private static final String AUCTION_ENDED = "ENDED";
    private static final String AUCTION_UNSOLD = "UNSOLD";
    private static final String BID_VALID = "VALID";

    private static final String DEPOSIT_LOCKED = "LOCKED";
    private static final String DEPOSIT_HELD = "HELD";
    private static final String DEPOSIT_REFUNDED = "REFUNDED";

    private static final String TXN_DEPOSIT_REFUND = "DEPOSIT_REFUND";
    private static final String TXN_SUCCESS = "SUCCESS";

    private final AuctionRepository auctionRepository;
    private final BidRepository bidRepository;
    private final AutoBidRepository autoBidRepository;
    private final AuctionDepositRepository depositRepository;
    private final WalletRepository walletRepository;
    private final WalletTransactionRepository walletTransactionRepository;
    private final ApplicationEventPublisher eventPublisher;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.backend.auction.service.WinnerPaymentClock paymentClock;

    public AuctionCloseService(AuctionRepository auctionRepository,
                               BidRepository bidRepository,
                               AutoBidRepository autoBidRepository,
                               AuctionDepositRepository depositRepository,
                               WalletRepository walletRepository,
                               WalletTransactionRepository walletTransactionRepository,
                               ApplicationEventPublisher eventPublisher) {
        this.eventPublisher = eventPublisher;
        this.auctionRepository = auctionRepository;
        this.bidRepository = bidRepository;
        this.autoBidRepository = autoBidRepository;
        this.depositRepository = depositRepository;
        this.walletRepository = walletRepository;
        this.walletTransactionRepository = walletTransactionRepository;
    }

    /** @return true nếu phiên vừa được chốt trong lần gọi này; false nếu không cần/không thể chốt (đã chốt, bị huỷ, được gia hạn...). */
    @Transactional
    public boolean close(Long auctionId) {
        OffsetDateTime now = OffsetDateTime.now();

        Auction auction = auctionRepository.findByIdForUpdate(auctionId).orElse(null);
        if (auction == null || !AUCTION_ACTIVE.equals(auction.getStatus()) || auction.getEndTime().isAfter(now)) {
            return false;
        }

        Bid top = bidRepository
                .findFirstByAuction_AuctionIdAndStatusOrderByBidAmountDescBidIdAsc(auctionId, BID_VALID)
                .orElse(null);
        // Legacy auctions without a reserve retain the previous closing behavior.
        boolean unsold = auction.getReservePrice() != null
                && (top == null || top.getBidAmount().compareTo(auction.getReservePrice()) < 0);
        Long winnerId = top == null || unsold ? null : top.getUser().getUserId();

        settle(auction, auctionId, unsold ? AUCTION_UNSOLD : AUCTION_ENDED, winnerId,
                winnerId == null ? null : top.getBidAmount(), now);
        return true;
    }

    /**
     * Chốt phiên bằng Mua ngay (S-27, BID-09): Buyer thắng ở giá Mua ngay, phiên ENDED ngay lúc này
     * (end_time = now nên cửa sổ thanh toán 24 giờ tính từ lúc mua, như phiên thắng thường), cọc của Buyer HELD,
     * cọc người khác hoàn lại. Người gọi PHẢI đang giữ khoá dòng auction (AuctionBidLock#acquire) — cùng khoá với
     * đặt giá — và đã kiểm tra mọi điều kiện, nên Mua ngay và bid cuối không thể cùng thắng.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void closeByBuyNow(Auction lockedAuction, Long buyerId, String idempotencyKey, OffsetDateTime now) {
        lockedAuction.setEndTime(now);
        lockedAuction.setClosedByBuyNow(true);
        lockedAuction.setBuyNowIdempotencyKey(idempotencyKey);
        settle(lockedAuction, lockedAuction.getAuctionId(), AUCTION_ENDED, buyerId, lockedAuction.getSpotPrice(), now);
    }

    /** Kết quả hủy phiên: trạng thái trước khi hủy và số cọc đã hoàn. */
    public record CancelOutcome(String previousStatus, int refundedDeposits) {
    }

    /**
     * Hủy phiên SCHEDULED/ACTIVE (mục 6.8, BR-AUC-06): khoá cùng dòng với đặt giá, CANCELLED kèm lý do/bằng chứng/người hủy,
     * kết thúc auto-bid, hoàn 100% mọi cọc LOCKED, không phạt ai. Không sửa lịch sử bid. Người gọi kiểm tra quyền và ngưỡng.
     * Flush ngay để truy vấn JDBC sau đó trong cùng transaction thấy trạng thái mới.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public CancelOutcome cancel(Long auctionId, Long actorId, String reason, String evidenceJson) {
        OffsetDateTime now = OffsetDateTime.now();
        Auction auction = auctionRepository.findByIdForUpdate(auctionId).orElse(null);
        if (auction == null) {
            throw new com.nexus.backend.common.exception.ApiException(org.springframework.http.HttpStatus.NOT_FOUND, "Auction not found");
        }
        String before = auction.getStatus();
        if (!"SCHEDULED".equals(before) && !AUCTION_ACTIVE.equals(before)) {
            throw new com.nexus.backend.common.exception.ApiException(org.springframework.http.HttpStatus.CONFLICT,
                    "Only SCHEDULED or ACTIVE auctions can be cancelled (current: " + before + ")");
        }
        auction.setStatus("CANCELLED");
        auction.setClosedAt(now);
        auction.setCancelReason(reason);
        auction.setCancelEvidence(evidenceJson);
        auction.setCancelledBy(actorId);
        auction.setCancelledAt(now);
        autoBidRepository.endAllByAuctionId(auctionId, now);
        int refunded = 0;
        for (AuctionDeposit deposit : depositRepository.findAllByAuctionId(auctionId)) {
            if (DEPOSIT_LOCKED.equals(deposit.getStatus())) {
                refund(deposit, now);
                refunded++;
            }
        }
        auctionRepository.flush();
        eventPublisher.publishEvent(new AuctionChangedEvent(auctionId));
        log.info("Auction {} CANCELLED by {} (was {}), refunded deposits={}", auctionId, actorId, before, refunded);
        return new CancelOutcome(before, refunded);
    }

    /** Ghi kết quả phiên, kết thúc auto-bid, xử lý cọc LOCKED (người thắng HELD, người khác hoàn) và báo realtime. */
    private void settle(Auction auction, Long auctionId, String status, Long winnerId, BigDecimal price,
                        OffsetDateTime now) {
        auction.setStatus(status);
        auction.setClosedAt(now);
        auction.setWinnerId(winnerId);
        auction.setHammerPrice(winnerId == null ? null : price);
        if (winnerId != null && paymentClock != null) {
            paymentClock.onWinner(auction); // thiếu số đo đóng gói: chưa tính giờ thanh toán
        }

        autoBidRepository.endAllByAuctionId(auctionId, now);

        List<AuctionDeposit> deposits = depositRepository.findAllByAuctionId(auctionId);
        for (AuctionDeposit deposit : deposits) {
            if (!DEPOSIT_LOCKED.equals(deposit.getStatus())) {
                continue; // PENDING / đã xử lý từ trước
            }
            if (winnerId != null && winnerId.equals(deposit.getUser().getUserId())) {
                deposit.setStatus(DEPOSIT_HELD);
            } else {
                refund(deposit, now);
            }
        }

        eventPublisher.publishEvent(new AuctionChangedEvent(auctionId));
        log.info("Auction {} {}{}: winner={}, hammer={}, deposits={}", auctionId, auction.getStatus(),
                auction.isClosedByBuyNow() ? " (buy now)" : "", winnerId, auction.getHammerPrice(), deposits.size());
    }

    /** Hoàn cọc: held_balance -> balance, ghi lịch sử ví. Lỗi ví/số dư ném exception để rollback cả lần đóng phiên. */
    private void refund(AuctionDeposit deposit, OffsetDateTime now) {
        Long userId = deposit.getUser().getUserId();
        Wallet wallet = walletRepository.findByUserIdForUpdate(userId).orElse(null);
        if (wallet == null) {
            log.error("Không hoàn được cọc {}: user {} chưa có ví", deposit.getDepositId(), userId);
            throw new IllegalStateException("Deposit refund failed: wallet missing for user " + userId);
        }

        BigDecimal amount = deposit.getRequiredAmount();
        if (wallet.getHeldBalance().compareTo(amount) < 0) {
            // Dữ liệu lệch (held_balance nhỏ hơn số cọc): không tạo tiền từ hư không, dừng và báo lỗi.
            log.error("Không hoàn được cọc {}: held_balance {} < {}", deposit.getDepositId(), wallet.getHeldBalance(), amount);
            throw new IllegalStateException("Deposit refund failed: insufficient held balance for user " + userId);
        }
        wallet.setHeldBalance(wallet.getHeldBalance().subtract(amount));
        wallet.setBalance(wallet.getBalance().add(amount));

        WalletTransaction txn = new WalletTransaction();
        txn.setWallet(wallet);
        txn.setTransactionType(TXN_DEPOSIT_REFUND);
        txn.setAmount(amount);
        txn.setStatus(TXN_SUCCESS);
        walletTransactionRepository.save(txn);

        deposit.setStatus(DEPOSIT_REFUNDED);
        deposit.setRefundedAt(now);
    }
}
