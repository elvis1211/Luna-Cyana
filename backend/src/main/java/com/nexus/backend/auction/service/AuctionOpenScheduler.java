package com.nexus.backend.auction.service;

import com.nexus.backend.auction.repository.AuctionRepository;
import java.time.OffsetDateTime;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Định kỳ mở các auction SCHEDULED đã tới giờ bắt đầu (start_time <= now): SCHEDULED -> ACTIVE.
 * Đối xứng với AuctionCloseScheduler (ACTIVE -> ENDED). Thiếu bước này thì phiên "Upcoming" hết giờ đếm ngược
 * vẫn kẹt ở SCHEDULED: thẻ không thành Live, không đặt giá được.
 *
 * Chu kỳ chỉnh bằng app.auction.open-interval-ms (mặc định 5000ms).
 */
@Slf4j
@Component
public class AuctionOpenScheduler {

    private final AuctionRepository auctionRepository;

    public AuctionOpenScheduler(AuctionRepository auctionRepository) {
        this.auctionRepository = auctionRepository;
    }

    @Scheduled(fixedDelayString = "${app.auction.open-interval-ms:5000}", initialDelay = 3000)
    @Transactional
    public void openDueAuctions() {
        int opened = auctionRepository.openDueAuctions(OffsetDateTime.now());
        if (opened > 0) {
            log.info("Đã mở {} phiên đấu giá tới giờ bắt đầu", opened);
        }
    }
}
