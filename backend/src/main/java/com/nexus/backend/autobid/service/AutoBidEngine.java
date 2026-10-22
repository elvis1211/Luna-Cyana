package com.nexus.backend.autobid.service;

import com.nexus.backend.autobid.repository.AutoBidRepository;
import com.nexus.backend.bid.repository.BidRepository;
import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.autobid.entity.AutoBid;
import com.nexus.backend.bid.entity.Bid;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Bộ máy auto-bid (proxy bidding).
 *
 * Quy tắc: mỗi lần chạy, chừng nào còn một auto-bid ACTIVE KHÔNG phải người đang dẫn đầu mà trần (max_bid_amount)
 * còn đủ cho bid tối thiểu kế tiếp, thì auto-bid có trần cao nhất (bằng trần: đăng ký sớm hơn) sẽ đặt giá:
 *
 *     giá mới = min( max_bid_amount , giá hiện tại + max(bid_increment của auto-bid, bước giá của auction) )
 *     (auction chưa có bid nào: đặt đúng giá khởi điểm)
 *
 * Lặp lại cho tới khi không còn ai đặt tiếp được. Auto-bid không thể theo nổi nữa -> LIMIT_EXCEEDED.
 *
 * Hàm {@link #resolve(Auction)} dùng chung cho mọi nơi làm giá thay đổi: gọi sau khi user bật/sửa auto-bid,
 * và NÊN gọi thêm ngay sau khi lưu một bid thủ công (place-bid) để các auto-bid khác phản ứng lại.
 */
@Component
public class AutoBidEngine {

    private static final String BID_VALID = "VALID";
    private static final String AUCTION_ACTIVE = "ACTIVE";

    /** Chặn vòng lặp quá dài khi bước giá quá nhỏ so với khoảng cách giữa các trần (phần còn lại chạy ở lần kích hoạt sau). */
    private static final int MAX_BIDS_PER_RUN = 1000;

    /** Anti-sniping: bid rơi vào 5 phút cuối thì gia hạn thêm 5 phút (tối đa 1 lần cho mỗi lần chạy). */
    private static final Duration SNIPING_WINDOW = Duration.ofMinutes(5);
    private static final Duration EXTENSION = Duration.ofMinutes(5);

    private final BidRepository bidRepository;
    private final AutoBidRepository autoBidRepository;

    public AutoBidEngine(BidRepository bidRepository, AutoBidRepository autoBidRepository) {
        this.bidRepository = bidRepository;
        this.autoBidRepository = autoBidRepository;
    }

    /**
     * Chạy các auto-bid của một auction. BẮT BUỘC gọi trong transaction đang giữ khoá auction
     * (AuctionRepository#findByIdForUpdate) để hai luồng không đặt giá chồng lên nhau.
     *
     * @return số bid tự động đã được đặt
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public int resolve(Auction auction) {
        OffsetDateTime now = OffsetDateTime.now();
        if (!isOpen(auction, now)) {
            return 0;
        }

        Bid top = bidRepository
                .findFirstByAuction_AuctionIdAndStatusOrderByBidAmountDescBidIdAsc(auction.getAuctionId(), BID_VALID)
                .orElse(null);
        BigDecimal price = top == null ? null : top.getBidAmount();
        Long leaderId = top == null ? null : top.getUser().getUserId();

        List<AutoBid> autoBids = autoBidRepository.findActiveByAuctionId(auction.getAuctionId());
        boolean extended = false;
        int placed = 0;

        while (true) {
            BigDecimal minNext = price == null ? auction.getStartPrice() : price.add(auction.getBidIncrement());

            // Auto-bid không phải người dẫn đầu mà trần < bid tối thiểu kế tiếp thì không bao giờ theo nổi nữa
            AutoBid challenger = null;
            for (AutoBid ab : autoBids) {
                if (!ab.isActive() || ab.getUser().getUserId().equals(leaderId)) {
                    continue;
                }
                if (ab.getMaxBidAmount().compareTo(minNext) < 0) {
                    ab.setStatus(AutoBid.LIMIT_EXCEEDED);
                    ab.setUpdatedAt(OffsetDateTime.now());
                } else if (challenger == null) {
                    challenger = ab; // danh sách đã sắp trần cao nhất trước
                }
            }
            if (challenger == null || placed >= MAX_BIDS_PER_RUN) {
                break;
            }

            BigDecimal amount = price == null
                    ? auction.getStartPrice()
                    : price.add(challenger.getBidIncrement().max(auction.getBidIncrement()))
                           .min(challenger.getMaxBidAmount());

            OffsetDateTime bidTime = OffsetDateTime.now();
            Bid bid = new Bid();
            bid.setUser(challenger.getUser());
            bid.setAuction(auction);
            bid.setBidAmount(amount);
            bid.setBidTime(bidTime);
            bid.setStatus(BID_VALID);
            bidRepository.save(bid);

            price = amount;
            leaderId = challenger.getUser().getUserId();
            placed++;

            if (!extended && Duration.between(bidTime, auction.getEndTime()).compareTo(SNIPING_WINDOW) <= 0) {
                auction.setEndTime(auction.getEndTime().plus(EXTENSION));
                extended = true;
            }
        }
        return placed;
    }

    private static boolean isOpen(Auction auction, OffsetDateTime now) {
        return AUCTION_ACTIVE.equals(auction.getStatus())
                && !now.isBefore(auction.getStartTime())
                && now.isBefore(auction.getEndTime());
    }
}
