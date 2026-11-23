package com.nexus.backend.order.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Trả hàng về kho cho đơn bán trực tiếp VNPAY hết hạn giữ (mặc định 15 phút) mà chưa thanh toán.
 * Mỗi đơn một transaction riêng; chạy lặp hay song song với IPN cũng chỉ trả hàng một lần (khoá dòng đơn, RES-08).
 */
@Slf4j
@Component
public class DirectOrderExpiryScheduler {

    static final int BATCH_SIZE = 50;

    private final DirectOrderService service;

    public DirectOrderExpiryScheduler(DirectOrderService service) {
        this.service = service;
    }

    @Scheduled(fixedDelayString = "${app.order.direct-sale.expiry-interval-ms:30000}", initialDelay = 20000)
    public void releaseExpiredHolds() {
        for (Long orderId : service.dueHolds(BATCH_SIZE)) {
            try {
                if (service.expireHold(orderId)) {
                    log.info("Direct order {} reservation expired; stock returned", orderId);
                }
            } catch (Exception e) {
                log.warn("Direct order {} expiry will retry next run", orderId, e);
            }
        }
        if (cart == null) {
            return;
        }
        for (Long groupId : cart.dueGroups(BATCH_SIZE)) {
            try {
                if (cart.expireGroup(groupId)) {
                    log.info("Checkout group {} reservation expired; stock returned", groupId);
                }
            } catch (Exception e) {
                log.warn("Checkout group {} expiry will retry next run", groupId, e);
            }
        }
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private DirectCartService cart;
}
