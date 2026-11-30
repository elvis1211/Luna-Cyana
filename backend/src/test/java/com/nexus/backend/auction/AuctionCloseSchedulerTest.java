package com.nexus.backend.auction;

import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.auction.service.AuctionCloseScheduler;
import com.nexus.backend.auction.service.AuctionCloseService;
import java.util.List;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Job chốt phiên: phiên lỗi không chặn phiên khác, nhưng lần chạy phải báo lỗi để JobMonitor ghi FAILED thay vì OK. */
class AuctionCloseSchedulerTest {

    private final AuctionRepository repository = mock(AuctionRepository.class);
    private final AuctionCloseService close = mock(AuctionCloseService.class);
    private final AuctionCloseScheduler scheduler = new AuctionCloseScheduler(repository, close);

    @Test
    void failedCloseIsReportedAfterTheOtherAuctionsAreClosed() {
        when(repository.findDueAuctionIds(any())).thenReturn(List.of(7L, 8L));
        when(close.close(7L)).thenThrow(new IllegalStateException("boom"));
        when(close.close(8L)).thenReturn(true);

        IllegalStateException e = assertThrows(IllegalStateException.class, scheduler::closeDueAuctions);

        verify(close).close(8L);
        assertTrue(e.getMessage().contains("AUC-007"), e.getMessage());
        assertTrue(e.getMessage().contains("1/2"), e.getMessage());
    }

    @Test
    void cleanRunDoesNotThrow() {
        when(repository.findDueAuctionIds(any())).thenReturn(List.of(9L));
        when(close.close(9L)).thenReturn(true);
        assertDoesNotThrow(scheduler::closeDueAuctions);
    }
}
