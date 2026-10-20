package com.nexus.backend.auction.service;

import com.nexus.backend.auction.repository.AuctionRepository;
import java.time.OffsetDateTime;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Định kỳ quét các auction ACTIVE đã quá end_time và chốt từng phiên.
 * Mỗi phiên chạy trong transaction riêng (AuctionCloseService#close) nên một phiên lỗi không chặn các phiên khác;
 * phiên lỗi vẫn còn ACTIVE nên lần quét sau sẽ thử lại.
 *
 * Chu kỳ chỉnh bằng app.auction.close-interval-ms (mặc định 5000ms).
 */
@Slf4j
@Component
public class AuctionCloseScheduler {

    private final AuctionRepository auctionRepository;
    private final AuctionCloseService closeService;

    public AuctionCloseScheduler(AuctionRepository auctionRepository, AuctionCloseService closeService) {
        this.auctionRepository = auctionRepository;
        this.closeService = closeService;
    }

    @Scheduled(fixedDelayString = "${app.auction.close-interval-ms:5000}", initialDelay = 5000)
    public void closeDueAuctions() {
        List<Long> due = auctionRepository.findDueAuctionIds(OffsetDateTime.now());
        for (Long id : due) {
            try {
                closeService.close(id);
            } catch (Exception e) {
                log.error("Chốt auction {} thất bại, sẽ thử lại ở lần quét sau", id, e);
            }
        }
    }
}
