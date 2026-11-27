package com.nexus.backend.bid.service.impl;

import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.auction.event.AuctionChangedEvent;
import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.auction.service.AuctionBidLock;
import com.nexus.backend.auction.service.AuctionAntiSniping;
import com.nexus.backend.auctiondeposit.entity.AuctionDeposit;
import com.nexus.backend.auctiondeposit.repository.AuctionDepositRepository;
import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.autobid.service.AutoBidEngine;
import com.nexus.backend.bid.dto.request.PlaceBidRequest;
import com.nexus.backend.bid.dto.response.AuctionBidsResponse;
import com.nexus.backend.bid.dto.response.NextMinimumBidResponse;
import com.nexus.backend.bid.dto.response.PlaceBidResponse;
import com.nexus.backend.bid.entity.Bid;
import com.nexus.backend.bid.repository.BidRepository;
import com.nexus.backend.bid.service.BidLog;
import com.nexus.backend.bid.service.BidPlacementService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.exception.CodedApiException;
import com.nexus.backend.common.response.PaginationResponse;
import com.nexus.backend.common.util.BidIncrements;
import com.nexus.backend.common.util.HighBidGuard;
import com.nexus.backend.common.util.PublicId;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BidPlacementServiceImpl implements BidPlacementService {

    /** Mã lỗi 409 khi bid chạm giá Mua ngay (FE: BUY_NOW_CONFIRM_REQUIRED trong utils/bidIncrement.ts). */
    public static final String BUY_NOW_CONFIRM_REQUIRED = "BUY_NOW_CONFIRM_REQUIRED";
    private static final String AUCTION_ACTIVE = "ACTIVE";
    private static final String BID_VALID = "VALID";
    private static final String DEPOSIT_LOCKED = "LOCKED";
    private static final int MAX_PAGE_SIZE = 50;
    private static final int MAX_IDEMPOTENCY_KEY_LENGTH = 100;

    private final AuctionRepository auctionRepository;
    private final AuctionBidLock auctionBidLock;
    private final AuctionAntiSniping antiSniping;

    /** BR-REP-02: chặn thao tác mới khi điểm uy tín ở mức Hạn chế/Khoá (null trong unit test dựng tay) */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.backend.reputation.ReputationService reputation;
    private final AuctionDepositRepository depositRepository;
    private final BidRepository bidRepository;
    private final UserRepository userRepository;
    private final AutoBidEngine autoBidEngine;
    private final ApplicationEventPublisher eventPublisher;

    public BidPlacementServiceImpl(AuctionRepository auctionRepository,
                                   AuctionBidLock auctionBidLock,
                                   AuctionDepositRepository depositRepository,
                                   BidRepository bidRepository,
                                   UserRepository userRepository,
                                   AutoBidEngine autoBidEngine,
                                   ApplicationEventPublisher eventPublisher, AuctionAntiSniping antiSniping) {
        this.auctionRepository = auctionRepository;
        this.auctionBidLock = auctionBidLock;
        this.depositRepository = depositRepository;
        this.bidRepository = bidRepository;
        this.userRepository = userRepository;
        this.autoBidEngine = autoBidEngine;
        this.eventPublisher = eventPublisher;
        this.antiSniping = antiSniping;
    }

    @Override
    @Transactional(readOnly = true)
    public NextMinimumBidResponse nextMinimum(String auctionPublicId) {
        Auction auction = auctionRepository.findById(parseAuctionId(auctionPublicId))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Auction not found"));
        requireOpen(auction);

        Bid top = topBid(auction.getAuctionId());
        BigDecimal currentPrice = top == null ? auction.getStartPrice() : top.getBidAmount();
        BigDecimal increment = BidIncrements.of(auction, currentPrice);
        BigDecimal next = nextMinimum(auction, top);
        return new NextMinimumBidResponse(
                PublicId.format(PublicId.AUCTION, auction.getAuctionId()),
                currentPrice,
                increment,
                next,
                List.of(next, next.add(increment), next.add(increment.multiply(BigDecimal.TWO))),
                auction.getEndTime().toInstant());
    }

    @Override
    @Transactional
    public PlaceResult placeBid(Long userId, PlaceBidRequest request, String idempotencyKey) {
        if (!Boolean.TRUE.equals(request.confirmBinding())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "confirm_binding must be true");
        }
        String key = idempotencyKey == null || idempotencyKey.isBlank() ? null : idempotencyKey.trim();
        if (key != null && key.length() > MAX_IDEMPOTENCY_KEY_LENGTH) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Idempotency-Key is too long");
        }
        // Khoá auction: từ đây tới hết transaction chỉ một luồng được đặt giá trên auction này
        Auction auction = auctionBidLock.acquire(parseAuctionId(request.auctionId()))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Auction not found"));
        Long auctionId = auction.getAuctionId();

        // Kiểm tra trước mọi điều kiện: bid gốc có thể đã làm user dẫn đầu, hoặc phiên đã đóng lúc client gửi lại.
        // Đang giữ khoá auction nên hai request trùng không thể cùng lọt qua đây.
        if (key != null) {
            Bid original = bidRepository.findByUser_UserIdAndAuction_AuctionIdAndIdempotencyKey(userId, auctionId, key).orElse(null);
            if (original != null) {
                return new PlaceResult(toResponse(auction, original, userId, false), false);
            }
        }
        requireOpen(auction);

        if (auctionRepository.countInventoryByProductAndUser(auction.getProduct().getProductId(), userId) > 0) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Seller cannot bid on own auction");
        }
        AuctionDeposit deposit = depositRepository.findByUser_UserIdAndAuction_AuctionId(userId, auctionId).orElse(null);
        if (deposit == null || !DEPOSIT_LOCKED.equals(deposit.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "Deposit not registered");
        }
        if (reputation != null) {
            reputation.requireNotRestricted(userId, com.nexus.backend.reputation.ReputationRole.BUYER, "place new bids");
        }

        Bid top = topBid(auctionId);
        BigDecimal amount = request.bidAmount().setScale(2, RoundingMode.HALF_UP);
        // BID-10: bid từ giá Mua ngay trở lên không ghi như bid thường; FE hiện hộp xác nhận rồi gọi buy-now.
        // Chỉ áp dụng khi Mua ngay còn dùng được (giá hiện tại chưa chạm giá Mua ngay).
        BigDecimal spot = auction.getSpotPrice();
        BigDecimal currentPrice = top == null ? auction.getStartPrice() : top.getBidAmount();
        if (spot != null && amount.compareTo(spot) >= 0 && currentPrice.compareTo(spot) < 0) {
            throw new CodedApiException(HttpStatus.CONFLICT, BUY_NOW_CONFIRM_REQUIRED,
                    "Bid reaches the buy now price. Confirm buy now instead",
                    Map.of("buy_now_price", spot, "bid_amount", amount));
        }
        if (top != null && top.getUser().getUserId().equals(userId)) {
            throw new ApiException(HttpStatus.CONFLICT, "You are already the highest bidder");
        }
        if (amount.compareTo(nextMinimum(auction, top)) < 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Bid is lower than current_price + bid_increment");
        }
        HighBidGuard.requireConfirmation(amount, top == null ? auction.getStartPrice() : top.getBidAmount(), request.confirmHighAmount());

        OffsetDateTime now = OffsetDateTime.now();
        requireOpen(auction, now);
        Bid bid = new Bid();
        bid.setUser(userRepository.getReferenceById(userId));
        bid.setAuction(auction);
        bid.setBidAmount(amount);
        bid.setBidTime(now);
        bid.setStatus(BID_VALID);
        bid.setIdempotencyKey(key);
        bid = bidRepository.save(bid);

        boolean extended = antiSniping.extend(auction, userId, now);

        // Auto-bid của người khác phản ứng ngay (có thể vượt giá vừa đặt)
        autoBidEngine.resolve(auction, !extended);
        bidRepository.flush();
        eventPublisher.publishEvent(new AuctionChangedEvent(auctionId));

        return new PlaceResult(toResponse(auction, bid, userId, extended), true);
    }

    private PlaceBidResponse toResponse(Auction auction, Bid bid, Long userId, boolean extended) {
        Bid leader = topBid(auction.getAuctionId());
        return new PlaceBidResponse(
                "Bid placed",
                PublicId.format(PublicId.BID, bid.getBidId()),
                PublicId.format(PublicId.AUCTION, auction.getAuctionId()),
                bid.getBidAmount(),
                leader.getBidAmount(),
                leader.getUser().getUserId().equals(userId),
                nextMinimum(auction, leader),
                auction.getEndTime().toInstant(),
                extended);
    }

    @Override
    @Transactional(readOnly = true)
    public AuctionBidsResponse history(Long userId, String auctionPublicId, int page, int size) {
        return bidLog(auctionPublicId, page, size).forViewer(userId);
    }

    @Override
    @Transactional(readOnly = true)
    public BidLog bidLog(String auctionPublicId, int page, int size) {
        Long auctionId = parseAuctionId(auctionPublicId);
        if (!auctionRepository.existsById(auctionId)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Auction not found");
        }
        int p = Math.max(1, page);
        int s = Math.min(Math.max(1, size), MAX_PAGE_SIZE);

        Bid top = topBid(auctionId);
        Page<Bid> bids = bidRepository.findByAuction_AuctionIdAndStatusOrderByBidIdDesc(
                auctionId, BID_VALID, PageRequest.of(p - 1, s));

        List<BidLog.Entry> entries = bids.getContent().stream()
                .map(b -> {
                    Long bidderId = b.getUser().getUserId();
                    return new BidLog.Entry(
                            bidderId,
                            PublicId.format(PublicId.BID, b.getBidId()),
                            "Paddle #" + bidderId,
                            b.getBidAmount(),
                            b.getBidTime().toInstant(),
                            top != null && top.getBidId().equals(b.getBidId()) ? "LEADING" : "OUTBID",
                            b.isAutoBid());
                })
                .toList();

        return new BidLog(
                PublicId.format(PublicId.AUCTION, auctionId),
                bids.getTotalElements(),
                entries,
                PaginationResponse.of(p, s, bids.getTotalElements()));
    }

    private static Long parseAuctionId(String auctionPublicId) {
        if (auctionPublicId == null || auctionPublicId.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "auction_id is required");
        }
        Long id = PublicId.parse(PublicId.AUCTION, auctionPublicId);
        if (id == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Auction not found");
        }
        return id;
    }

    private static void requireOpen(Auction auction) {
        requireOpen(auction, OffsetDateTime.now());
    }

    private static void requireOpen(Auction auction, OffsetDateTime now) {
        if (!AUCTION_ACTIVE.equals(auction.getStatus())
                || now.isBefore(auction.getStartTime()) || !now.isBefore(auction.getEndTime())) {
            throw new ApiException(HttpStatus.GONE, "Auction has not started or has already ended");
        }
        com.nexus.backend.auction.service.AuctionProductAvailability.requireListed(auction);
    }

    private Bid topBid(Long auctionId) {
        return bidRepository
                .findFirstByAuction_AuctionIdAndStatusOrderByBidAmountDescBidIdAsc(auctionId, BID_VALID)
                .orElse(null);
    }

    /** Chưa có bid: đúng giá khởi điểm; có rồi: giá cao nhất + bước giá theo chính sách của phiên. */
    private static BigDecimal nextMinimum(Auction auction, Bid top) {
        return top == null ? auction.getStartPrice() : top.getBidAmount().add(BidIncrements.of(auction, top.getBidAmount()));
    }
}
