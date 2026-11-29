package com.nexus.backend.bid.service;

import com.nexus.backend.auction.dto.response.AuctionDetailResponse;
import com.nexus.backend.auction.service.AuctionQueryService;
import com.nexus.backend.auctiondeposit.dto.response.DepositRequirementResponse;
import com.nexus.backend.auctiondeposit.service.DepositService;
import com.nexus.backend.autobid.dto.response.AutoBidDetailResponse;
import com.nexus.backend.autobid.service.AutoBidService;
import com.nexus.backend.bid.dto.response.AuctionRoomResponse;
import com.nexus.backend.bid.dto.response.NextMinimumBidResponse;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Supplier;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * Dữ liệu sống của phòng đấu giá. Phần công khai được giữ trong bộ nhớ tối đa CACHE_TTL và xoá ngay khi phiên đổi
 * (AuctionStreamService nhận AuctionChangedEvent), nên nhiều người xem cùng lúc vẫn chỉ tốn một lần đọc DB.
 *
 * Không bọc transaction ở đây: các service bên dưới báo 404/410 bằng exception, nếu dùng chung một transaction
 * thì exception đó đánh dấu rollback-only và làm hỏng cả request.
 */
@Service
public class AuctionRoomService {

    private static final int BID_LOG_SIZE = 50;
    private static final Duration CACHE_TTL = Duration.ofSeconds(2);
    private static final int CLEANUP_THRESHOLD = 1_000;

    private final AuctionQueryService auctionQueryService;
    private final BidPlacementService bidPlacementService;
    private final DepositService depositService;
    private final AutoBidService autoBidService;
    private final org.springframework.jdbc.core.JdbcTemplate jdbc;

    private final ConcurrentHashMap<Long, AuctionRoomSnapshot> cache = new ConcurrentHashMap<>();
    private final AtomicLong lastVersion = new AtomicLong();

    public AuctionRoomService(AuctionQueryService auctionQueryService,
                              BidPlacementService bidPlacementService,
                              DepositService depositService,
                              AutoBidService autoBidService, org.springframework.jdbc.core.JdbcTemplate jdbc) {
        this.auctionQueryService = auctionQueryService;
        this.bidPlacementService = bidPlacementService;
        this.depositService = depositService;
        this.autoBidService = autoBidService;
        this.jdbc = jdbc;
    }

    public AuctionRoomResponse room(Long userId, String auctionPublicId, boolean includePersonal) {
        AuctionRoomSnapshot snapshot = snapshot(parseAuctionId(auctionPublicId));
        String publicId = snapshot.auction().auctionId();
        DepositRequirementResponse deposit = includePersonal ? orNull(() -> depositService.requirement(userId, publicId)) : null;
        AutoBidDetailResponse autoBid = includePersonal ? orNull(() -> autoBidService.get(userId, publicId)) : null;
        return new AuctionRoomResponse(snapshot.version(), snapshot.auction(), snapshot.bids().forViewer(userId),
                snapshot.nextMinimum(), deposit, autoBid,
                includePersonal ? viewerOrder(userId, snapshot.auctionId()) : null);
    }

    private java.util.Map<String, Object> viewerOrder(Long buyerId, Long auctionId) {
        return jdbc.query("""
                select o.order_id, o.order_status, o.payment_status
                from commerce.orders o
                where o.user_id=? and o.payment_status in ('PAID','HELD','REFUNDED')
                  and exists (select 1 from trading.order_product p where p.order_id=o.order_id and p.auction_id=?)
                order by o.order_id desc limit 1
                """, rs -> rs.next() ? java.util.Map.of(
                        "order_id", PublicId.format("ORD", rs.getLong("order_id")),
                        "order_status", rs.getString("order_status"),
                        "payment_status", rs.getString("payment_status")) : null, buyerId, auctionId);
    }

    /** Snapshot còn hạn trong cache, hết hạn thì đọc lại DB. Auction không tồn tại hoặc buyer chưa được xem -> 404. */
    public AuctionRoomSnapshot snapshot(Long auctionId) {
        AuctionRoomSnapshot cached = cache.get(auctionId);
        if (cached != null && !isExpired(cached, Instant.now())) {
            return cached;
        }
        return rebuild(auctionId);
    }

    /** Luôn đọc lại DB: dùng khi phiên vừa đổi, không được đẩy dữ liệu trong cache cho người xem. */
    public AuctionRoomSnapshot rebuild(Long auctionId) {
        // Lấy version trước khi đọc: lần đọc bắt đầu sau luôn có version lớn hơn
        long version = lastVersion.updateAndGet(v -> Math.max(v + 1, System.currentTimeMillis()));
        String publicId = PublicId.format(PublicId.AUCTION, auctionId);
        AuctionDetailResponse auction = auctionQueryService.auctionDetail(publicId);
        BidLog bids = bidPlacementService.bidLog(publicId, 1, BID_LOG_SIZE);
        NextMinimumBidResponse next = orNull(() -> bidPlacementService.nextMinimum(publicId));
        AuctionRoomSnapshot snapshot = new AuctionRoomSnapshot(version, auctionId, auction, bids, next, Instant.now());

        if (cache.size() > CLEANUP_THRESHOLD) {
            Instant now = Instant.now();
            cache.values().removeIf(s -> isExpired(s, now));
        }
        cache.put(auctionId, snapshot);
        return snapshot;
    }

    public void evict(Long auctionId) {
        cache.remove(auctionId);
    }

    public Long parseAuctionId(String auctionPublicId) {
        Long id = PublicId.parse(PublicId.AUCTION, auctionPublicId);
        if (id == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Auction not found");
        }
        return id;
    }

    private static boolean isExpired(AuctionRoomSnapshot snapshot, Instant now) {
        return snapshot.builtAt().plus(CACHE_TTL).isBefore(now);
    }

    /** next-minimum trả 410 khi phiên không mở, auto-bid trả 404 khi chưa bật: coi là không có dữ liệu. */
    private static <T> T orNull(Supplier<T> call) {
        try {
            return call.get();
        } catch (ApiException ex) {
            return null;
        }
    }
}
