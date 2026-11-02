package com.nexus.backend.autobid;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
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
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class AutoBidEngineTest {

    @Test
    @DisplayName("Auto-bid đặt giá theo bước giá của giá hiện tại, bỏ qua bước đã lưu, và dừng khi vượt trần")
    void resolve_usesIncrementOfCurrentPrice() {
        BidRepository bidRepository = mock(BidRepository.class);
        AutoBidRepository autoBidRepository = mock(AutoBidRepository.class);
        when(bidRepository.findFirstByAuction_AuctionIdAndStatusOrderByBidAmountDescBidIdAsc(any(), any()))
                .thenReturn(Optional.empty());

        Auction auction = new Auction();
        auction.setStatus("ACTIVE");
        auction.setStartPrice(new BigDecimal("1000000.00"));
        auction.setStartTime(OffsetDateTime.now().minusHours(1));
        auction.setEndTime(OffsetDateTime.now().plusDays(1));

        AutoBid higher = autoBid(1L, "1300000.00", auction);
        AutoBid lower = autoBid(2L, "1200000.00", auction);
        when(autoBidRepository.findActiveByAuctionId(any())).thenReturn(List.of(higher, lower));

        int placed = new AutoBidEngine(bidRepository, autoBidRepository).resolve(auction);

        ArgumentCaptor<Bid> saved = ArgumentCaptor.forClass(Bid.class);
        verify(bidRepository, times(5)).save(saved.capture());
        assertEquals(5, placed);
        List<String> amounts = saved.getAllValues().stream()
                .map(b -> b.getBidAmount().stripTrailingZeros().toPlainString())
                .toList();
        // Bước giá đổi từ 50.000 lên 60.000 khi giá đạt 1.100.000
        assertEquals(List.of("1000000", "1050000", "1100000", "1160000", "1220000"), amounts);
        assertEquals(AutoBid.LIMIT_EXCEEDED, lower.getStatus());
        assertEquals(AutoBid.ACTIVE, higher.getStatus());
    }

    private static AutoBid autoBid(Long userId, String max, Auction auction) {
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
