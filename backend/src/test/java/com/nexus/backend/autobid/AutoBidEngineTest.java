package com.nexus.backend.autobid;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.autobid.entity.AutoBid;
import com.nexus.backend.autobid.repository.AutoBidRepository;
import com.nexus.backend.autobid.service.AutoBidEngine;
import com.nexus.backend.bid.entity.Bid;
import com.nexus.backend.bid.repository.BidRepository;
import com.nexus.backend.user.entity.User;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class AutoBidEngineTest {

    private BidRepository bidRepository;
    private AutoBidRepository autoBidRepository;
    private Auction auction;

    @BeforeEach
    void setUp() {
        bidRepository = mock(BidRepository.class);
        autoBidRepository = mock(AutoBidRepository.class);
        when(bidRepository.findFirstByAuction_AuctionIdAndStatusOrderByBidAmountDescBidIdAsc(any(), any()))
                .thenReturn(Optional.empty());

        auction = new Auction();
        var product = new com.nexus.backend.product.entity.Product();
        product.setStatus("ACTIVE");
        auction.setProduct(product);
        auction.setStatus("ACTIVE");
        auction.setStartPrice(new BigDecimal("1000000.00"));
        auction.setStartTime(OffsetDateTime.now().minusHours(1));
        auction.setEndTime(OffsetDateTime.now().plusDays(1));
    }

    @Test
    @DisplayName("Giá cuối theo bước giá của giá hiện tại, chỉ ghi 2 dòng: người thua rồi người thắng")
    void resolve_writesOnlyLastTwoBids() {
        AutoBid higher = autoBid(1L, "1300000.00");
        AutoBid lower = autoBid(2L, "1200000.00");

        int placed = resolve(higher, lower);

        assertEquals(2, placed);
        // Đường đi trong bộ nhớ: 1.000.000, 1.050.000, 1.100.000, 1.160.000, 1.220.000 (bước 60.000 từ 1.100.000)
        assertEquals(List.of("1160000", "1220000"), savedAmounts(2));
        assertEquals(AutoBid.LIMIT_EXCEEDED, lower.getStatus());
        assertEquals(AutoBid.ACTIVE, higher.getStatus());
    }

    @Test
    @DisplayName("Nhiều người cùng bật auto-bid vẫn chỉ ghi 2 dòng và mọi người thua đều LIMIT_EXCEEDED")
    void resolve_manyAutoBids_stillWritesTwoBids() {
        AutoBid first = autoBid(1L, "50000000.00");
        AutoBid second = autoBid(2L, "40000000.00");
        AutoBid third = autoBid(3L, "30000000.00");
        AutoBid fourth = autoBid(4L, "20000000.00");

        assertEquals(2, resolve(first, second, third, fourth));

        assertEquals(AutoBid.ACTIVE, first.getStatus());
        assertEquals(AutoBid.LIMIT_EXCEEDED, second.getStatus());
        assertEquals(AutoBid.LIMIT_EXCEEDED, third.getStatus());
        assertEquals(AutoBid.LIMIT_EXCEEDED, fourth.getStatus());
    }

    @Test
    @DisplayName("Trần cao hơn nhưng không đủ bước kế tiếp vẫn thắng ở đúng mức trần")
    void resolve_higherMaxBelowNextStep_winsAtOwnMax() {
        AutoBid higher = autoBid(1L, "1090000.00");
        AutoBid lower = autoBid(2L, "1050000.00");

        assertEquals(2, resolve(higher, lower));

        assertEquals(List.of("1050000", "1090000"), savedAmounts(2));
        assertEquals(AutoBid.ACTIVE, higher.getStatus());
        assertEquals(AutoBid.LIMIT_EXCEEDED, lower.getStatus());
    }

    @Test
    @DisplayName("Bằng trần thì người đăng ký sớm hơn (đứng trước trong danh sách) thắng và là dòng dẫn đầu duy nhất ở mức đó")
    void resolve_equalMax_earlierRegistrationWins() {
        AutoBid earlier = autoBid(1L, "1050000.00");
        AutoBid later = autoBid(2L, "1050000.00");

        assertEquals(1, resolve(earlier, later));

        ArgumentCaptor<Bid> saved = ArgumentCaptor.forClass(Bid.class);
        verify(bidRepository, times(1)).save(saved.capture());
        assertEquals(earlier.getUser(), saved.getValue().getUser());
        assertEquals(0, new BigDecimal("1050000").compareTo(saved.getValue().getBidAmount()));
        assertEquals(AutoBid.LIMIT_EXCEEDED, later.getStatus());
    }

    @Test
    @DisplayName("Bid do engine đặt được đánh dấu is_auto_bid")
    void resolve_marksBidsAsAuto() {
        resolve(autoBid(1L, "1300000.00"), autoBid(2L, "1200000.00"));

        ArgumentCaptor<Bid> saved = ArgumentCaptor.forClass(Bid.class);
        verify(bidRepository, times(2)).save(saved.capture());
        assertTrue(saved.getAllValues().stream().allMatch(Bid::isAutoBid));
    }

    @Test
    @DisplayName("Người dẫn đầu là auto-bid duy nhất thì không tự đẩy giá")
    void resolve_soleAutoBidLeading_placesNothing() {
        AutoBid only = autoBid(1L, "5000000.00");
        Bid top = new Bid();
        top.setUser(only.getUser());
        top.setBidAmount(new BigDecimal("1000000.00"));
        when(bidRepository.findFirstByAuction_AuctionIdAndStatusOrderByBidAmountDescBidIdAsc(any(), any()))
                .thenReturn(Optional.of(top));

        assertEquals(0, resolve(only));

        verify(bidRepository, never()).save(any());
    }

    private int resolve(AutoBid... autoBids) {
        when(autoBidRepository.findActiveByAuctionId(any())).thenReturn(List.of(autoBids));
        return new AutoBidEngine(bidRepository, autoBidRepository, mock(com.nexus.backend.auction.service.AuctionAntiSniping.class)).resolve(auction);
    }

    private List<String> savedAmounts(int count) {
        ArgumentCaptor<Bid> saved = ArgumentCaptor.forClass(Bid.class);
        verify(bidRepository, times(count)).save(saved.capture());
        return saved.getAllValues().stream()
                .map(b -> b.getBidAmount().stripTrailingZeros().toPlainString())
                .toList();
    }

    private AutoBid autoBid(Long userId, String max) {
        User user = mock(User.class);
        when(user.getUserId()).thenReturn(userId);
        AutoBid autoBid = new AutoBid();
        autoBid.setUser(user);
        autoBid.setAuction(auction);
        autoBid.setMaxBidAmount(new BigDecimal(max));
        autoBid.setBidIncrement(new BigDecimal("1.00")); // giá trị lưu trong cột không ảnh hưởng tới giá đặt
        autoBid.setStatus(AutoBid.ACTIVE);
        return autoBid;
    }
}
