package com.nexus.backend.bid;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.backend.auction.dto.response.AuctionDetailResponse;
import com.nexus.backend.auction.event.AuctionChangedEvent;
import com.nexus.backend.bid.service.AuctionRoomService;
import com.nexus.backend.bid.service.AuctionRoomSnapshot;
import com.nexus.backend.bid.service.AuctionStreamService;
import com.nexus.backend.bid.service.BidLog;
import com.nexus.backend.common.exception.ApiException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class AuctionStreamServiceTest {

    private static final Long AUCTION_ID = 7L;
    private static final String PUBLIC_ID = "AUC-007";

    private AuctionRoomService roomService;
    private AuctionStreamService streamService;

    @BeforeEach
    void setUp() {
        roomService = mock(AuctionRoomService.class);
        when(roomService.parseAuctionId(PUBLIC_ID)).thenReturn(AUCTION_ID);
        when(roomService.snapshot(AUCTION_ID)).thenReturn(snapshot("ACTIVE"));
        when(roomService.rebuild(AUCTION_ID)).thenReturn(snapshot("ACTIVE"));
        streamService = new AuctionStreamService(roomService, 100);
    }

    @Test
    @DisplayName("Nhiều lần đổi giá giữa hai lần flush chỉ đọc DB một lần, dù có nhiều người xem")
    void flush_coalescesChanges() {
        assertNotNull(streamService.subscribe(1L, PUBLIC_ID));
        assertNotNull(streamService.subscribe(2L, PUBLIC_ID));

        streamService.onAuctionChanged(new AuctionChangedEvent(AUCTION_ID));
        streamService.onAuctionChanged(new AuctionChangedEvent(AUCTION_ID));
        streamService.onAuctionChanged(new AuctionChangedEvent(AUCTION_ID));
        streamService.flush();
        streamService.flush();

        verify(roomService, times(1)).rebuild(AUCTION_ID);
    }

    @Test
    @DisplayName("Không có người xem thì đổi giá chỉ xoá cache, không đọc DB")
    void noViewers_noRebuild() {
        streamService.onAuctionChanged(new AuctionChangedEvent(AUCTION_ID));
        streamService.flush();

        verify(roomService).evict(AUCTION_ID);
        verify(roomService, never()).rebuild(AUCTION_ID);
    }

    @Test
    @DisplayName("Phiên không mở -> 410")
    void subscribe_closedAuction_isGone() {
        when(roomService.snapshot(AUCTION_ID)).thenReturn(snapshot("ENDED"));

        ApiException ex = assertThrows(ApiException.class, () -> streamService.subscribe(1L, PUBLIC_ID));
        assertEquals(HttpStatus.GONE, ex.getStatus());
    }

    @Test
    @DisplayName("Quá 5 kết nối của một user -> 429, user khác vẫn kết nối được")
    void subscribe_limitsStreamsPerUser() {
        for (int i = 0; i < 5; i++) {
            streamService.subscribe(1L, PUBLIC_ID);
        }

        ApiException ex = assertThrows(ApiException.class, () -> streamService.subscribe(1L, PUBLIC_ID));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, ex.getStatus());
        assertNotNull(streamService.subscribe(2L, PUBLIC_ID));
    }

    @Test
    @DisplayName("Server hết chỗ -> 503")
    void subscribe_limitsTotalStreams() {
        AuctionStreamService small = new AuctionStreamService(roomService, 1);
        small.subscribe(1L, PUBLIC_ID);

        ApiException ex = assertThrows(ApiException.class, () -> small.subscribe(2L, PUBLIC_ID));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, ex.getStatus());
    }

    private static AuctionRoomSnapshot snapshot(String status) {
        AuctionDetailResponse auction = new AuctionDetailResponse(PUBLIC_ID, "PRD-001", "USR-001",
                BigDecimal.TEN, BigDecimal.TEN, BigDecimal.ONE, status, Instant.now(), Instant.now(), "007", "Watches", "HN", 0);
        BidLog bids = new BidLog(PUBLIC_ID, 0, List.of(), null);
        return new AuctionRoomSnapshot(System.currentTimeMillis(), AUCTION_ID, auction, bids, null, Instant.now());
    }
}
