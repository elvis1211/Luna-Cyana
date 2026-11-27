package com.nexus.backend.autobid.service.impl;

import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.auction.event.AuctionChangedEvent;
import com.nexus.backend.auction.service.AuctionBidLock;
import com.nexus.backend.auctiondeposit.repository.AuctionDepositRepository;
import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.autobid.dto.request.AutoBidRequest;
import com.nexus.backend.autobid.dto.response.AutoBidDetailResponse;
import com.nexus.backend.autobid.dto.response.AutoBidResponse;
import com.nexus.backend.autobid.repository.AutoBidRepository;
import com.nexus.backend.autobid.service.AutoBidEngine;
import com.nexus.backend.autobid.service.AutoBidService;
import com.nexus.backend.bid.repository.BidRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.BidIncrements;
import com.nexus.backend.common.util.HighBidGuard;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.auctiondeposit.entity.AuctionDeposit;
import com.nexus.backend.autobid.entity.AutoBid;
import com.nexus.backend.bid.entity.Bid;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AutoBidServiceImpl implements AutoBidService {

    private static final String AUCTION_ACTIVE = "ACTIVE";
    private static final String BID_VALID = "VALID";
    /** Chỉ cọc đang LOCKED mới được phép đấu giá. */
    private static final String DEPOSIT_LOCKED = "LOCKED";

    private final AuctionBidLock auctionBidLock;
    private final AuctionDepositRepository depositRepository;
    private final AutoBidRepository autoBidRepository;
    private final BidRepository bidRepository;
    private final UserRepository userRepository;
    private final AutoBidEngine engine;
    private final ApplicationEventPublisher eventPublisher;
    private final AuctionRepository auctionRepository;

    /** BR-REP-02: chặn thao tác mới khi điểm uy tín ở mức Hạn chế/Khoá (null trong unit test dựng tay) */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.backend.reputation.ReputationService reputation;

    public AutoBidServiceImpl(AuctionBidLock auctionBidLock,
                              AuctionDepositRepository depositRepository,
                              AutoBidRepository autoBidRepository,
                              BidRepository bidRepository,
                              UserRepository userRepository,
                              AutoBidEngine engine,
                              ApplicationEventPublisher eventPublisher,
                              AuctionRepository auctionRepository) {
        this.auctionBidLock = auctionBidLock;
        this.depositRepository = depositRepository;
        this.autoBidRepository = autoBidRepository;
        this.bidRepository = bidRepository;
        this.userRepository = userRepository;
        this.engine = engine;
        this.eventPublisher = eventPublisher;
        this.auctionRepository = auctionRepository;
    }

    @Override
    @Transactional
    public UpsertResult upsert(Long userId, String auctionPublicId, AutoBidRequest request) {
        Long auctionId = PublicId.parse(PublicId.AUCTION, auctionPublicId);
        if (auctionId == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Auction not found");
        }
        // Khoá auction: từ đây tới hết transaction chỉ một luồng được đặt giá trên auction này
        Auction auction = auctionBidLock.acquire(auctionId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Auction not found"));

        OffsetDateTime now = OffsetDateTime.now();
        if (!AUCTION_ACTIVE.equals(auction.getStatus())
                || now.isBefore(auction.getStartTime()) || !now.isBefore(auction.getEndTime())) {
            throw new ApiException(HttpStatus.GONE, "Auction has not started or has already ended");
        }
        com.nexus.backend.auction.service.AuctionProductAvailability.requireListed(auction);

        if (auctionRepository.countInventoryByProductAndUser(auction.getProduct().getProductId(), userId) > 0) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Seller cannot bid on own auction");
        }
        AuctionDeposit deposit = depositRepository
                .findByUser_UserIdAndAuction_AuctionId(userId, auctionId).orElse(null);
        if (deposit == null || !DEPOSIT_LOCKED.equals(deposit.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "Deposit not registered for this auction");
        }
        if (reputation != null) {
            reputation.requireNotRestricted(userId, com.nexus.backend.reputation.ReputationRole.BUYER, "set up auto-bids");
        }

        BigDecimal max = request.maxBidAmount().setScale(2, RoundingMode.HALF_UP);

        BigDecimal topAmount = topAmount(auctionId);
        BigDecimal increment = BidIncrements.of(auction, topAmount == null ? auction.getStartPrice() : topAmount);
        BigDecimal nextMinimum = topAmount == null
                ? auction.getStartPrice()
                : topAmount.add(increment);
        if (max.compareTo(nextMinimum) < 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "max_bid_amount is lower than the next minimum bid");
        }
        // Trần không được chạm giá Mua ngay: chạm giá Mua ngay thì Buyer phải bấm Mua ngay (BR-BID-05, mục 6.5 luật 6-7)
        BigDecimal spot = auction.getSpotPrice();
        if (spot != null && spot.signum() > 0 && max.compareTo(spot) >= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "max_bid_amount must be lower than the buy now price");
        }
        HighBidGuard.requireConfirmation(max, topAmount == null ? auction.getStartPrice() : topAmount, request.confirmHighAmount());

        AutoBid autoBid = autoBidRepository.findByUser_UserIdAndAuction_AuctionId(userId, auctionId).orElse(null);
        // Trần chỉ được tăng, không hạ thấp hơn mức đang giữ (BR-BID-05, AT-07)
        if (autoBid != null && autoBid.isActive() && max.compareTo(autoBid.getMaxBidAmount()) < 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "max_bid_amount cannot be lower than the current maximum");
        }
        boolean created = autoBid == null;
        if (created) {
            autoBid = new AutoBid();
            autoBid.setUser(userRepository.getReferenceById(userId));
            autoBid.setAuction(auction);
            autoBid.setCreatedAt(now);
        }
        autoBid.setMaxBidAmount(max);
        autoBid.setBidIncrement(increment); // cột NOT NULL; khi đấu giá bước giá được tính theo giá hiện tại
        autoBid.setStatus(AutoBid.ACTIVE);     // sửa lại một auto-bid LIMIT_EXCEEDED/DEACTIVATED thì bật lại
        autoBid.setUpdatedAt(now);
        autoBid = autoBidRepository.save(autoBid);

        // Chạy ngay: nếu đang bị vượt giá, auto-bid sẽ đặt giá lấy lại vị trí dẫn đầu
        if (engine.resolve(auction) > 0) {
            eventPublisher.publishEvent(new AuctionChangedEvent(auctionId));
        }

        String message;
        if (!autoBid.isActive()) {
            // Engine vừa chuyển sang LIMIT_EXCEEDED: có auto-bid khác với trần cao hơn
            message = "Auto-bid saved, but another bidder's maximum is higher than yours";
        } else {
            message = created ? "Auto-bid created" : "Auto-bid updated";
        }
        return new UpsertResult(
                new AutoBidResponse(
                        message,
                        PublicId.format(PublicId.AUTO_BID, autoBid.getAutoBidId()),
                        PublicId.format(PublicId.AUCTION, auctionId),
                        autoBid.getMaxBidAmount(),
                        currentIncrement(auction),
                        autoBid.getStatus()),
                created);
    }

    @Override
    @Transactional(readOnly = true)
    public AutoBidDetailResponse get(Long userId, String auctionPublicId) {
        AutoBid autoBid = findMine(userId, auctionPublicId);
        Long auctionId = autoBid.getAuction().getAuctionId();
        BigDecimal myTop = bidRepository
                .findFirstByAuction_AuctionIdAndUser_UserIdAndStatusOrderByBidAmountDesc(auctionId, userId, BID_VALID)
                .map(Bid::getBidAmount)
                .orElse(BigDecimal.ZERO);
        return new AutoBidDetailResponse(
                PublicId.format(PublicId.AUTO_BID, autoBid.getAutoBidId()),
                PublicId.format(PublicId.AUCTION, auctionId),
                autoBid.getMaxBidAmount(),
                currentIncrement(autoBid.getAuction()),
                autoBid.getStatus(),
                myTop,
                AutoBid.LIMIT_EXCEEDED.equals(autoBid.getStatus()));
    }

    @Override
    @Transactional
    public void deactivate(Long userId, String auctionPublicId) {
        AutoBid autoBid = findMine(userId, auctionPublicId);
        if (autoBid.isActive() || AutoBid.LIMIT_EXCEEDED.equals(autoBid.getStatus())) {
            autoBid.setStatus(AutoBid.DEACTIVATED);
            autoBid.setUpdatedAt(OffsetDateTime.now());
        }
    }

    private BigDecimal topAmount(Long auctionId) {
        return bidRepository
                .findFirstByAuction_AuctionIdAndStatusOrderByBidAmountDescBidIdAsc(auctionId, BID_VALID)
                .map(Bid::getBidAmount)
                .orElse(null);
    }

    private BigDecimal currentIncrement(Auction auction) {
        BigDecimal topAmount = topAmount(auction.getAuctionId());
        return BidIncrements.of(auction, topAmount == null ? auction.getStartPrice() : topAmount);
    }

    private AutoBid findMine(Long userId, String auctionPublicId) {
        Long auctionId = PublicId.parse(PublicId.AUCTION, auctionPublicId);
        if (auctionId == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Auto-bid not found");
        }
        return autoBidRepository.findByUser_UserIdAndAuction_AuctionId(userId, auctionId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Auto-bid not found"));
    }
}
