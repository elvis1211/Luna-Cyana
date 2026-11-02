package com.nexus.backend.auction.event;

import com.nexus.backend.auth.service.MailService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Báo cho seller biết phiên đã được duyệt. Chỉ chạy SAU KHI transaction duyệt commit
 * (rollback thì không gửi gì). Lỗi gửi mail chỉ ghi log, không ảnh hưởng kết quả duyệt.
 */
@Component
public class AuctionApprovedListener {

    private static final Logger log = LoggerFactory.getLogger(AuctionApprovedListener.class);

    private final MailService mailService;

    public AuctionApprovedListener(MailService mailService) {
        this.mailService = mailService;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onAuctionApproved(AuctionApprovedEvent event) {
        if (event.sellerEmail() == null || event.sellerEmail().isBlank()) {
            log.warn("AuctionApproved #{}: không tìm thấy seller/email của sản phẩm, bỏ qua việc gửi thông báo", event.auctionId());
            return;
        }
        try {
            mailService.sendAuctionApproved(event.sellerEmail(), event.sellerName(), event.auctionTitle(), event.startTime());
        } catch (Exception ex) {
            log.error("AuctionApproved #{}: không gửi được email cho seller {}: {}", event.auctionId(), event.sellerEmail(), ex.getMessage(), ex);
        }
    }
}
