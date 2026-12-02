package com.nexus.backend.bid.service.impl;

import com.nexus.backend.auctiondeposit.repository.AuctionDepositRepository;
import com.nexus.backend.autobid.repository.AutoBidRepository;
import com.nexus.backend.bid.dto.response.BidSummaryResponse;
import com.nexus.backend.bid.dto.response.MyBidResponse;
import com.nexus.backend.bid.dto.response.MyBidsResponse;
import com.nexus.backend.bid.repository.BidRepository;
import com.nexus.backend.bid.service.BidService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.response.PaginationResponse;
import com.nexus.backend.common.util.BidIncrements;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.auctiondeposit.entity.AuctionDeposit;
import com.nexus.backend.autobid.entity.AutoBid;
import com.nexus.backend.bid.entity.Bid;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.entity.ProductImage;
import com.nexus.backend.product.repository.ProductImageRepository;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BidServiceImpl implements BidService {

    static final String LEADING = "LEADING";
    static final String OUTBID = "OUTBID";
    static final String WON = "WON";
    static final String LOST = "LOST";
    /** auction.settlement_status khi người thắng đã thanh toán xong phần còn lại */
    static final String SETTLEMENT_COMPLETED = "COMPLETED";
    /** auction.settlement_status khi kết quả lô bị huỷ và cọc người thắng đã hoàn */
    static final String SETTLEMENT_VOIDED = "VOIDED";
    static final String CANCELLED = "CANCELLED";

    private static final Set<String> STATUSES = Set.of(LEADING, OUTBID, WON, LOST, CANCELLED);
    private static final int MAX_PAGE_SIZE = 50;

    /** Auction.status trong DB. */
    private static final String AUCTION_ENDED = "ENDED";
    private static final String AUCTION_CANCELLED = "CANCELLED";
    private static final String AUCTION_UNSOLD = "UNSOLD";

    /** Deposit.status: người thắng được giữ cọc (HELD) cho tới khi thanh toán xong. */
    private static final String DEPOSIT_HELD = "HELD";

    private final BidRepository bidRepository;

    /** Hạn thanh toán của người thắng (cấu hình app.cart.payment-window-hours, tính từ lúc đủ dữ liệu) */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.backend.auction.service.WinnerPaymentClock paymentClock;
    private final AuctionDepositRepository depositRepository;
    private final AutoBidRepository autoBidRepository;
    private final ProductImageRepository productImageRepository;

    public BidServiceImpl(BidRepository bidRepository,
                          AuctionDepositRepository depositRepository,
                          AutoBidRepository autoBidRepository,
                          ProductImageRepository productImageRepository) {
        this.bidRepository = bidRepository;
        this.depositRepository = depositRepository;
        this.autoBidRepository = autoBidRepository;
        this.productImageRepository = productImageRepository;
    }

    /** Bid mới nhất của user trên một auction + trạng thái đã suy ra. */
    private record Row(Bid bid, Auction auction, BigDecimal topAmount, String status) {
    }

    @Override
    @Transactional(readOnly = true)
    public MyBidsResponse myBids(Long userId, String status, String keyword, int page, int size) {
        String statusFilter = normalizeStatus(status);
        int p = Math.max(1, page);
        int s = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        String kw = keyword == null ? "" : keyword.trim().toLowerCase(Locale.ROOT);

        List<Row> rows = loadRows(userId).stream()
                .filter(r -> statusFilter == null || r.status().equals(statusFilter))
                .filter(r -> kw.isEmpty()
                        || r.auction().getProduct().getProductName().toLowerCase(Locale.ROOT).contains(kw))
                .toList();

        int from = (int) Math.min((long) (p - 1) * s, rows.size());
        List<Row> pageRows = rows.subList(from, Math.min(from + s, rows.size()));

        return new MyBidsResponse(toResponses(userId, pageRows), PaginationResponse.of(p, s, rows.size()));
    }

    @Override
    @Transactional(readOnly = true)
    public BidSummaryResponse mySummary(Long userId) {
        List<Row> rows = loadRows(userId);

        Map<String, Integer> count = new HashMap<>();
        for (Row r : rows) {
            count.merge(r.status(), 1, Integer::sum);
        }
        int leading = count.getOrDefault(LEADING, 0);
        int outbid = count.getOrDefault(OUTBID, 0);

        // "Won - awaiting payment": đã thắng nhưng cọc vẫn đang HELD (chưa được cấn trừ vào đơn thanh toán)
        Set<Long> wonAuctionIds = rows.stream()
                .filter(r -> WON.equals(r.status()))
                .map(r -> r.auction().getAuctionId())
                .collect(Collectors.toSet());
        var held = wonAuctionIds.isEmpty() ? List.<com.nexus.backend.auctiondeposit.entity.AuctionDeposit>of() : depositRepository
                .findByUser_UserIdAndAuction_AuctionIdIn(userId, wonAuctionIds).stream()
                .filter(d -> DEPOSIT_HELD.equals(d.getStatus()))
                .toList();
        int awaitingPayment = held.size();
        int awaitingSeller = (int) held.stream().filter(d -> d.getAuction().isAwaitingSellerData()).count();

        return new BidSummaryResponse(
                rows.size(),
                leading + outbid,
                leading,
                outbid,
                awaitingPayment,
                count.getOrDefault(WON, 0),
                count.getOrDefault(LOST, 0),
                count.getOrDefault(CANCELLED, 0),
                awaitingSeller);
    }

    // ───────────────────────── nội bộ ─────────────────────────

    private static String normalizeStatus(String status) {
        if (status == null || status.isBlank()) {
            return null;
        }
        String s = status.trim().toUpperCase(Locale.ROOT);
        if (!STATUSES.contains(s)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid filter");
        }
        return s;
    }

    /** Toàn bộ dòng lịch sử của user (mỗi auction 1 dòng), bid mới nhất trước. */
    private List<Row> loadRows(Long userId) {
        List<Bid> latest = bidRepository.findLatestValidBidPerAuction(userId);
        if (latest.isEmpty()) {
            return List.of();
        }
        Set<Long> auctionIds = latest.stream()
                .map(b -> b.getAuction().getAuctionId())
                .collect(Collectors.toSet());
        Map<Long, BigDecimal> tops = new HashMap<>();
        bidRepository.findTopAmounts(auctionIds).forEach(t -> tops.put(t.getAuctionId(), t.getTopAmount()));

        return latest.stream().map(b -> {
            Auction a = b.getAuction();
            BigDecimal top = tops.getOrDefault(a.getAuctionId(), b.getBidAmount());
            return new Row(b, a, top, statusOf(a, b, top));
        }).toList();
    }

    /**
     * Trạng thái hiển thị của bid, suy ra từ trạng thái auction + giá cao nhất:
     *  - auction bị huỷ                         -> CANCELLED
     *  - auction đã kết thúc: bid của mình cao nhất ? WON : LOST
     *  - auction còn chạy:    bid của mình cao nhất ? LEADING : OUTBID
     */
    private static String statusOf(Auction auction, Bid mine, BigDecimal top) {
        boolean mineIsTop = mine.getBidAmount().compareTo(top) >= 0;
        return switch (auction.getStatus()) {
            case AUCTION_CANCELLED -> CANCELLED;
            // AUC-NEW-01: UNSOLD (không đạt giá sàn) cũng là phiên đã kết thúc, không phải "đang dẫn đầu".
            // Phiên đã chốt (closed_at) thì thắng / thua theo winner_id; dữ liệu cũ chưa chốt thì theo bid cao nhất.
            case AUCTION_ENDED, AUCTION_UNSOLD -> auction.getClosedAt() != null
                    ? (mine.getUser() != null && java.util.Objects.equals(auction.getWinnerId(), mine.getUser().getUserId()) ? WON : LOST)
                    : (AUCTION_ENDED.equals(auction.getStatus()) && mineIsTop ? WON : LOST);
            default -> mineIsTop ? LEADING : OUTBID;
        };
    }

    /** Ghép thêm ảnh, deposit, auto-bid cho các dòng của trang hiện tại (mỗi loại 1 query, không N+1). */
    private List<MyBidResponse> toResponses(Long userId, List<Row> rows) {
        if (rows.isEmpty()) {
            return List.of();
        }
        Set<Long> auctionIds = new HashSet<>();
        Set<Long> productIds = new HashSet<>();
        for (Row r : rows) {
            auctionIds.add(r.auction().getAuctionId());
            productIds.add(r.auction().getProduct().getProductId());
        }

        Map<Long, AuctionDeposit> deposits = new HashMap<>();
        depositRepository.findByUser_UserIdAndAuction_AuctionIdIn(userId, auctionIds)
                .forEach(d -> deposits.put(d.getAuction().getAuctionId(), d));

        Map<Long, AutoBid> autoBids = new HashMap<>();
        autoBidRepository.findByUser_UserIdAndAuction_AuctionIdIn(userId, auctionIds)
                .forEach(ab -> autoBids.put(ab.getAuction().getAuctionId(), ab));

        Map<Long, String> images = new HashMap<>();
        for (ProductImage img : productImageRepository.findByProductIds(productIds)) {
            images.putIfAbsent(img.getProduct().getProductId(), img.getImageUrl()); // ảnh chính đứng đầu
        }

        return rows.stream().map(r -> {
            Auction a = r.auction();
            Product product = a.getProduct();
            String status = r.status();
            boolean live = LEADING.equals(status) || OUTBID.equals(status);
            boolean finished = WON.equals(status) || LOST.equals(status);
            boolean paid = WON.equals(status) && SETTLEMENT_COMPLETED.equals(a.getSettlementStatus());
            boolean voided = WON.equals(status) && SETTLEMENT_VOIDED.equals(a.getSettlementStatus());

            AuctionDeposit d = deposits.get(a.getAuctionId());
            MyBidResponse.Deposit deposit = d == null
                    ? new MyBidResponse.Deposit(BigDecimal.ZERO, "PENDING")
                    : new MyBidResponse.Deposit(d.getRequiredAmount(), d.getStatus());

            AutoBid ab = autoBids.get(a.getAuctionId());
            MyBidResponse.AutoBidInfo autoBid = ab == null
                    ? null
                    : new MyBidResponse.AutoBidInfo(live && ab.isActive(), ab.getMaxBidAmount(), BidIncrements.of(a, r.topAmount()));

            return new MyBidResponse(
                    PublicId.format(PublicId.BID, r.bid().getBidId()),
                    PublicId.format(PublicId.AUCTION, a.getAuctionId()),
                    PublicId.format(PublicId.PRODUCT, product.getProductId()),
                    product.getProductName(),
                    images.get(product.getProductId()),
                    r.bid().getBidAmount(),
                    r.topAmount(),
                    BidIncrements.of(a, r.topAmount()),
                    a.getStartPrice(),
                    status,
                    a.getEndTime().toInstant(),
                    Boolean.TRUE.equals(a.getExtendedBidding()),
                    finished ? r.topAmount() : null,   // hammer price chỉ có khi auction đã chốt
                    deposit,
                    autoBid,
                    WON.equals(status) && !paid && !voided && a.isAwaitingSellerData(),
                    WON.equals(status) && !paid && !voided && paymentClock != null ? java.util.Optional.ofNullable(paymentClock.dueAt(a.paymentClockStart()))
                            .map(java.time.OffsetDateTime::toInstant).orElse(null) : null,
                    paid,
                    voided);
        }).toList();
    }
}
