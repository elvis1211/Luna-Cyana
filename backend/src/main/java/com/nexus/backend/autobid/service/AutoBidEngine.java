package com.nexus.backend.autobid.service;

import com.nexus.backend.autobid.repository.AutoBidRepository;
import com.nexus.backend.bid.repository.BidRepository;
import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.auction.service.AuctionAntiSniping;
import com.nexus.backend.autobid.entity.AutoBid;
import com.nexus.backend.bid.entity.Bid;
import com.nexus.backend.common.util.BidIncrements;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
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
 *     giá mới = giá hiện tại + bước giá theo giá hiện tại
 *     (auction chưa có bid nào: đặt đúng giá khởi điểm)
 *
 * Trong cuộc đua giữa các auto-bid, người xếp hạng cao hơn người đang dẫn đầu mà trần không đủ bước kế tiếp
 * vẫn thắng ở đúng mức trần của mình. Auto-bid không thể theo nổi nữa -> LIMIT_EXCEEDED.
 *
 * Cuộc đua được tính trong bộ nhớ rồi chỉ ghi 2 dòng: lượt cuối của người thắng và lượt cao nhất của người thua
 * ngay trước đó (để người thua vẫn thấy phiên trong My Bids). Nhờ vậy transaction giữ khoá auction rất ngắn,
 * dù khoảng cách giữa các trần lớn hay có nhiều người cùng bật auto-bid.
 *
 * Hàm {@link #resolve(Auction)} dùng chung cho mọi nơi làm giá thay đổi: gọi sau khi user bật/sửa auto-bid
 * và ngay sau khi lưu một bid thủ công (place-bid) để các auto-bid khác phản ứng lại.
 * Mỗi bid thực sự được ghi đều áp dụng anti-sniping trong cùng transaction/khoá.
 */
@Component
public class AutoBidEngine {

    private static final String BID_VALID = "VALID";
    private static final String AUCTION_ACTIVE = "ACTIVE";

    private final BidRepository bidRepository;
    private final AutoBidRepository autoBidRepository;
    private final AuctionAntiSniping antiSniping;

    public AutoBidEngine(BidRepository bidRepository, AutoBidRepository autoBidRepository, AuctionAntiSniping antiSniping) {
        this.bidRepository = bidRepository;
        this.autoBidRepository = autoBidRepository;
        this.antiSniping = antiSniping;
    }

    /** Một lượt đặt giá trong cuộc đua, chưa ghi DB. */
    private record PlannedBid(AutoBid autoBid, BigDecimal amount) {
    }

    /**
     * Chạy các auto-bid của một auction. BẮT BUỘC gọi trong transaction đang giữ khoá auction
     * (AuctionBidLock#acquire) để hai luồng không đặt giá chồng lên nhau.
     *
     * @return số bid tự động đã ghi vào DB (tối đa 2)
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public int resolve(Auction auction) {
        return resolve(auction, true);
    }

    /**
     * @param extendAllowed false khi bid tay vừa đặt trong cùng lượt đã cộng giờ: cả lượt (bid tay + auto-bid đáp trả)
     *                      chỉ cộng anti-sniping một lần (BR-BID-02, mục 6.4 luật 9)
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public int resolve(Auction auction, boolean extendAllowed) {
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
        List<PlannedBid> race = new ArrayList<>();

        while (true) {
            BigDecimal minNext = price == null ? auction.getStartPrice() : price.add(BidIncrements.of(auction, price));

            AutoBid challenger = null;
            BigDecimal amount = minNext;
            boolean passedLeader = false; // danh sách đã sắp theo hạng: chưa gặp người dẫn đầu = đang xếp hạng cao hơn họ
            for (AutoBid ab : autoBids) {
                if (!ab.isActive()) {
                    continue;
                }
                if (ab.getUser().getUserId().equals(leaderId)) {
                    passedLeader = true;
                    continue;
                }
                if (ab.getMaxBidAmount().compareTo(minNext) >= 0) {
                    if (challenger == null) {
                        challenger = ab;
                    }
                } else if (challenger == null && !race.isEmpty() && !passedLeader
                        && ab.getMaxBidAmount().compareTo(price) >= 0) {
                    // Không đủ bước kế tiếp nhưng xếp hạng cao hơn đối thủ trong cuộc đua: thắng ở đúng mức trần
                    challenger = ab;
                    amount = ab.getMaxBidAmount();
                } else {
                    // Auto-bid không phải người dẫn đầu mà trần < bid tối thiểu kế tiếp thì không bao giờ theo nổi nữa
                    ab.setStatus(AutoBid.LIMIT_EXCEEDED);
                    ab.setUpdatedAt(OffsetDateTime.now());
                }
            }
            if (challenger == null) {
                break;
            }

            race.add(new PlannedBid(challenger, amount));
            price = amount;
            leaderId = challenger.getUser().getUserId();
        }
        return save(auction, race, now, extendAllowed);
    }

    /** Ghi người thua trước người thắng để bid log (mới nhất trước) luôn có người dẫn đầu ở dòng đầu tiên. */
    private int save(Auction auction, List<PlannedBid> race, OffsetDateTime bidTime, boolean extendAllowed) {
        if (race.isEmpty()) {
            return 0;
        }
        PlannedBid winner = race.getLast();
        Long winnerId = winner.autoBid().getUser().getUserId();
        PlannedBid loser = null;
        for (int i = race.size() - 2; i >= 0 && loser == null; i--) {
            PlannedBid candidate = race.get(i);
            // Bằng giá người thắng thì bỏ qua: dòng đặt trước sẽ được tính là dẫn đầu (xem findFirst...BidIdAsc)
            if (!candidate.autoBid().getUser().getUserId().equals(winnerId)
                    && candidate.amount().compareTo(winner.amount()) < 0) {
                loser = candidate;
            }
        }
        if (loser != null) {
            bidRepository.save(toBid(auction, loser, bidTime));
        }
        bidRepository.save(toBid(auction, winner, bidTime));
        // Hai auto-bid đấu nhau được tính kết quả một lần nên chỉ cộng anti-sniping một lần
        if (extendAllowed) {
            antiSniping.extend(auction, winnerId, bidTime);
        }
        return loser != null ? 2 : 1;
    }

    private static Bid toBid(Auction auction, PlannedBid planned, OffsetDateTime bidTime) {
        Bid bid = new Bid();
        bid.setUser(planned.autoBid().getUser());
        bid.setAuction(auction);
        bid.setBidAmount(planned.amount());
        bid.setBidTime(bidTime);
        bid.setStatus(BID_VALID);
        bid.setAutoBid(true);
        return bid;
    }

    private static boolean isOpen(Auction auction, OffsetDateTime now) {
        return com.nexus.backend.auction.service.AuctionProductAvailability.listed(auction)
                && AUCTION_ACTIVE.equals(auction.getStatus())
                && !now.isBefore(auction.getStartTime())
                && now.isBefore(auction.getEndTime());
    }
}
