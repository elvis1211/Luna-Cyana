package com.nexus.backend.bid.service.impl;

import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.auction.repository.AuctionRepository;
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
import com.nexus.backend.bid.service.BidPlacementService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.response.PaginationResponse;
import com.nexus.backend.common.util.BidIncrements;
import com.nexus.backend.common.util.PublicId;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BidPlacementServiceImpl implements BidPlacementService {

    private static final String AUCTION_ACTIVE = "ACTIVE";
    private static final String BID_VALID = "VALID";
    private static final String DEPOSIT_LOCKED = "LOCKED";
    private static final int MAX_PAGE_SIZE = 50;

    /** Anti-sniping: bid rơi vào 5 phút cuối thì gia hạn thêm 5 phút (giống AutoBidEngine). */
    private static final Duration SNIPING_WINDOW = Duration.ofMinutes(5);
    private static final Duration EXTENSION = Duration.ofMinutes(5);

    private final AuctionRepository auctionRepository;
    private final AuctionDepositRepository depositRepository;
    private final BidRepository bidRepository;
    private final UserRepository userRepository;
    private final AutoBidEngine autoBidEngine;

    public BidPlacementServiceImpl(AuctionRepository auctionRepository,
                                   AuctionDepositRepository depositRepository,
                                   BidRepository bidRepository,
                                   UserRepository userRepository,
                                   AutoBidEngine autoBidEngine) {
        this.auctionRepository = auctionRepository;
        this.depositRepository = depositRepository;
        this.bidRepository = bidRepository;
        this.userRepository = userRepository;
        this.autoBidEngine = autoBidEngine;
    }

    @Override
    @Transactional(readOnly = true)
    public NextMinimumBidResponse nextMinimum(String auctionPublicId) {
        Auction auction = auctionRepository.findById(parseAuctionId(auctionPublicId))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Auction not found"));
        requireOpen(auction);

        Bid top = topBid(auction.getAuctionId());
        BigDecimal currentPrice = top == null ? auction.getStartPrice() : top.getBidAmount();
        BigDecimal increment = BidIncrements.of(currentPrice);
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
    public PlaceBidResponse placeBid(Long userId, PlaceBidRequest request) {
        if (!Boolean.TRUE.equals(request.confirmBinding())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "confirm_binding must be true");
        }
        // Khoá auction: từ đây tới hết transaction chỉ một luồng được đặt giá trên auction này
        Auction auction = auctionRepository.findByIdForUpdate(parseAuctionId(request.auctionId()))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Auction not found"));
        requireOpen(auction);
        Long auctionId = auction.getAuctionId();

        if (auctionRepository.countInventoryByProductAndUser(auction.getProduct().getProductId(), userId) > 0) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Seller cannot bid on own auction");
        }
        AuctionDeposit deposit = depositRepository.findByUser_UserIdAndAuction_AuctionId(userId, auctionId).orElse(null);
        if (deposit == null || !DEPOSIT_LOCKED.equals(deposit.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "Deposit not registered");
        }

        Bid top = topBid(auctionId);
        if (top != null && top.getUser().getUserId().equals(userId)) {
            throw new ApiException(HttpStatus.CONFLICT, "You are already the highest bidder");
        }
        BigDecimal amount = request.bidAmount().setScale(2, RoundingMode.HALF_UP);
        if (amount.compareTo(nextMinimum(auction, top)) < 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Bid is lower than current_price + bid_increment");
        }

        OffsetDateTime now = OffsetDateTime.now();
        Bid bid = new Bid();
        bid.setUser(userRepository.getReferenceById(userId));
        bid.setAuction(auction);
        bid.setBidAmount(amount);
        bid.setBidTime(now);
        bid.setStatus(BID_VALID);
        bid = bidRepository.save(bid);

        OffsetDateTime endBefore = auction.getEndTime();
        if (Duration.between(now, endBefore).compareTo(SNIPING_WINDOW) <= 0) {
            auction.setEndTime(endBefore.plus(EXTENSION));
        }

        // Auto-bid của người khác phản ứng ngay (có thể vượt giá vừa đặt)
        autoBidEngine.resolve(auction);
        bidRepository.flush();

        Bid leader = topBid(auctionId);
        return new PlaceBidResponse(
                "Bid placed",
                PublicId.format(PublicId.BID, bid.getBidId()),
                PublicId.format(PublicId.AUCTION, auctionId),
                amount,
                leader.getBidAmount(),
                leader.getUser().getUserId().equals(userId),
                nextMinimum(auction, leader),
                auction.getEndTime().toInstant(),
                auction.getEndTime().isAfter(endBefore));
    }

    @Override
    @Transactional(readOnly = true)
    public AuctionBidsResponse history(Long userId, String auctionPublicId, int page, int size) {
        Long auctionId = parseAuctionId(auctionPublicId);
        if (!auctionRepository.existsById(auctionId)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Auction not found");
        }
        int p = Math.max(1, page);
        int s = Math.min(Math.max(1, size), MAX_PAGE_SIZE);

        Bid top = topBid(auctionId);
        Page<Bid> bids = bidRepository.findByAuction_AuctionIdAndStatusOrderByBidIdDesc(
                auctionId, BID_VALID, PageRequest.of(p - 1, s));

        List<AuctionBidsResponse.Item> items = bids.getContent().stream()
                .map(b -> {
                    Long bidderId = b.getUser().getUserId();
                    return new AuctionBidsResponse.Item(
                            PublicId.format(PublicId.BID, b.getBidId()),
                            "Paddle #" + bidderId,
                            b.getBidAmount(),
                            b.getBidTime().toInstant(),
                            top != null && top.getBidId().equals(b.getBidId()) ? "LEADING" : "OUTBID",
                            bidderId.equals(userId));
                })
                .toList();

        return new AuctionBidsResponse(
                PublicId.format(PublicId.AUCTION, auctionId),
                bids.getTotalElements(),
                items,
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
        OffsetDateTime now = OffsetDateTime.now();
        if (!AUCTION_ACTIVE.equals(auction.getStatus())
                || now.isBefore(auction.getStartTime()) || !now.isBefore(auction.getEndTime())) {
            throw new ApiException(HttpStatus.GONE, "Auction has not started or has already ended");
        }
    }

    private Bid topBid(Long auctionId) {
        return bidRepository
                .findFirstByAuction_AuctionIdAndStatusOrderByBidAmountDescBidIdAsc(auctionId, BID_VALID)
                .orElse(null);
    }

    /** Chưa có bid: đúng giá khởi điểm; có rồi: giá cao nhất + bước giá tính theo giá đó. */
    private static BigDecimal nextMinimum(Auction auction, Bid top) {
        return top == null ? auction.getStartPrice() : top.getBidAmount().add(BidIncrements.of(top.getBidAmount()));
    }
}
