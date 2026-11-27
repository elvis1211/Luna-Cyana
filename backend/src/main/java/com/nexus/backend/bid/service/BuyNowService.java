package com.nexus.backend.bid.service;

import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.auction.service.AuctionBidLock;
import com.nexus.backend.auction.service.AuctionCloseService;
import com.nexus.backend.auctiondeposit.entity.AuctionDeposit;
import com.nexus.backend.auctiondeposit.repository.AuctionDepositRepository;
import com.nexus.backend.bid.dto.response.BuyNowResponse;
import com.nexus.backend.bid.entity.Bid;
import com.nexus.backend.bid.repository.BidRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.exception.CodedApiException;
import com.nexus.backend.common.util.PublicId;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Mua ngay (S-27, BID-08/09/10): Buyer chốt lô đang đấu giá tại giá Mua ngay (spot_price, tuỳ chọn khi lập phiên).
 * <p>
 * Khoá dòng auction bằng {@link AuctionBidLock}, CÙNG khoá với đặt giá và auto-bid, nên Mua ngay và một bid
 * không thể chen nhau: hai người bấm cùng lúc thì người sau chờ khoá, thấy phiên đã ENDED và nhận 410.
 * Chốt lô dùng chung {@link AuctionCloseService} (người thắng giữ cọc HELD, người khác được hoàn cọc).
 */
@Service
public class BuyNowService {

    public static final String BUY_NOW_NOT_AVAILABLE = "BUY_NOW_NOT_AVAILABLE";
    public static final String MSG_NO_BUY_NOW = "This auction has no buy now price";
    public static final String MSG_PRICE_REACHED = "Current price has reached the buy now price";
    public static final String MSG_ENDED = "Auction has not started or has already ended";
    public static final String MSG_SELLER = "Seller cannot buy own auction";
    public static final String MSG_DEPOSIT = "Deposit not registered";

    private static final String AUCTION_ACTIVE = "ACTIVE";
    private static final String DEPOSIT_LOCKED = "LOCKED";
    private static final String BID_VALID = "VALID";
    private static final int MAX_IDEMPOTENCY_KEY_LENGTH = 100;

    private final AuctionBidLock auctionBidLock;
    private final AuctionRepository auctionRepository;
    private final AuctionDepositRepository depositRepository;
    private final BidRepository bidRepository;
    private final AuctionCloseService auctionCloseService;
    private final long paymentHours;

    /** BR-REP-02: chặn thao tác mới khi điểm uy tín ở mức Hạn chế/Khoá (null trong unit test dựng tay) */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.backend.reputation.ReputationService reputation;

    public BuyNowService(AuctionBidLock auctionBidLock, AuctionRepository auctionRepository,
                         AuctionDepositRepository depositRepository, BidRepository bidRepository,
                         AuctionCloseService auctionCloseService,
                         @Value("${app.cart.payment-window-hours:24}") long paymentHours) {
        this.auctionBidLock = auctionBidLock;
        this.auctionRepository = auctionRepository;
        this.depositRepository = depositRepository;
        this.bidRepository = bidRepository;
        this.auctionCloseService = auctionCloseService;
        if (paymentHours < 1) throw new IllegalArgumentException("Payment window must be positive");
        this.paymentHours = paymentHours;
    }

    /**
     * POST /api/v1/auctions/{auctionId}/buy-now.
     *
     * @throws ApiException 400 Idempotency-Key quá dài; 404 không có phiên; 410 phiên chưa mở/đã kết thúc;
     *                      409 BUY_NOW_NOT_AVAILABLE (không có giá Mua ngay / giá hiện tại đã chạm giá Mua ngay);
     *                      403 Seller tự mua; 409 chưa khoá cọc
     */
    @Transactional
    public BuyNowResponse buyNow(Long userId, String auctionPublicId, String idempotencyKey) {
        String key = idempotencyKey == null || idempotencyKey.isBlank() ? null : idempotencyKey.trim();
        if (key != null && key.length() > MAX_IDEMPOTENCY_KEY_LENGTH) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Idempotency-Key is too long");
        }
        Long auctionId = auctionPublicId == null ? null : PublicId.parse(PublicId.AUCTION, auctionPublicId);
        if (auctionId == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Auction not found");
        }
        // Từ đây tới hết transaction chỉ một luồng (Mua ngay, đặt giá, auto-bid) thao tác trên phiên này
        Auction auction = auctionBidLock.acquire(auctionId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Auction not found"));

        // Gửi lại cùng key sau lỗi mạng: trả kết quả cũ thay vì 410
        if (key != null && auction.isClosedByBuyNow() && userId.equals(auction.getWinnerId())
                && key.equals(auction.getBuyNowIdempotencyKey())) {
            return toResponse(auction);
        }

        // PostgreSQL lưu tới micro giây: cắt trước để payment_due_at trả về khớp giá trị đã lưu (và khớp lần gửi lại)
        OffsetDateTime now = OffsetDateTime.now().truncatedTo(ChronoUnit.MICROS);
        if (!AUCTION_ACTIVE.equals(auction.getStatus())
                || now.isBefore(auction.getStartTime()) || !now.isBefore(auction.getEndTime())) {
            throw new ApiException(HttpStatus.GONE, MSG_ENDED);
        }
        com.nexus.backend.auction.service.AuctionProductAvailability.requireListed(auction);
        BigDecimal spot = auction.getSpotPrice();
        if (spot == null) {
            throw new CodedApiException(HttpStatus.CONFLICT, BUY_NOW_NOT_AVAILABLE, MSG_NO_BUY_NOW, null);
        }
        if (auctionRepository.countInventoryByProductAndUser(auction.getProduct().getProductId(), userId) > 0) {
            throw new ApiException(HttpStatus.FORBIDDEN, MSG_SELLER);
        }
        AuctionDeposit deposit = deposit(userId, auctionId);
        if (deposit == null || !DEPOSIT_LOCKED.equals(deposit.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, MSG_DEPOSIT);
        }
        if (reputation != null) {
            reputation.requireNotRestricted(userId, com.nexus.backend.reputation.ReputationRole.BUYER, "buy now");
        }
        Bid top = bidRepository.findFirstByAuction_AuctionIdAndStatusOrderByBidAmountDescBidIdAsc(auctionId, BID_VALID)
                .orElse(null);
        BigDecimal currentPrice = top == null ? auction.getStartPrice() : top.getBidAmount();
        if (currentPrice.compareTo(spot) >= 0) {
            throw new CodedApiException(HttpStatus.CONFLICT, BUY_NOW_NOT_AVAILABLE, MSG_PRICE_REACHED,
                    Map.of("buy_now_price", spot, "current_price", currentPrice));
        }

        // Existing history, room and payment screens identify the winner through the leading VALID bid.
        // The auction lock prevents a competing bid; the purchase's idempotency key lives on the auction only.
        Bid purchase = new Bid();
        purchase.setAuction(auction);
        purchase.setUser(deposit.getUser());
        purchase.setBidAmount(spot);
        purchase.setBidTime(now);
        purchase.setStatus(BID_VALID);
        bidRepository.saveAndFlush(purchase);
        auction.setBuyNowDepositApplied(deposit.getRequiredAmount());
        auctionCloseService.closeByBuyNow(auction, userId, key, now);
        auctionRepository.flush();
        return toResponse(auction);
    }

    private AuctionDeposit deposit(Long userId, Long auctionId) {
        return depositRepository.findByUser_UserIdAndAuction_AuctionId(userId, auctionId).orElse(null);
    }

    private BuyNowResponse toResponse(Auction auction) {
        BigDecimal price = auction.getHammerPrice();
        BigDecimal applied = auction.getBuyNowDepositApplied();
        BigDecimal remaining = price.subtract(applied).max(BigDecimal.ZERO);
        return new BuyNowResponse("Buy now successful", PublicId.format(PublicId.AUCTION, auction.getAuctionId()),
                price, applied, remaining,
                // null: người bán còn thiếu số đo đóng gói, hạn thanh toán chưa bắt đầu tính (V64)
                auction.paymentClockStart() == null ? null : auction.paymentClockStart().plusHours(paymentHours).toInstant());
    }
}
