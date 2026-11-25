package com.nexus.backend.order.service;

import java.util.List;
import java.util.function.LongPredicate;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Các mốc tự động của đơn Mua trên sàn (đặc tả v0.8 mục 4.3, 7.1): tự xác nhận sau 1 giờ, cảnh báo 48 giờ chưa có vận đơn,
 * tự huỷ 72 giờ, chuyển Staff khi GHN 4 ngày chưa lấy hàng, hoàn tất sau 7 ngày giao. Mỗi đơn một transaction riêng.
 */
@Component
@ConditionalOnProperty(name = "app.order.lifecycle-job.enabled", havingValue = "true", matchIfMissing = true)
public class DirectOrderLifecycleJob {

    private static final Logger log = LoggerFactory.getLogger(DirectOrderLifecycleJob.class);

    private final DirectOrderLifecycleService service;
    private final OrderReceiptService receipts;

    public DirectOrderLifecycleJob(DirectOrderLifecycleService service, OrderReceiptService receipts) {
        this.service = service;
        this.receipts = receipts;
    }

    @Scheduled(fixedDelayString = "${app.order.lifecycle-job.interval:60s}", initialDelayString = "${app.order.lifecycle-job.initial-delay:45s}")
    public void run() {
        step("auto-confirm", service::dueAutoConfirm, service::autoConfirm);
        step("waybill-warning", service::dueWaybillWarning, service::warnNoWaybill);
        step("auto-cancel", service::dueAutoCancel, service::autoCancelNoWaybill);
        step("pickup-delay", service::duePickupDelay, service::flagPickupDelay);
        step("complete", service::dueCompletion, service::complete);
        // Đơn đấu giá: hết 7 ngày sau khi giao, không có Return thì hoàn tất (Buyer có thể xác nhận sớm hơn)
        step("complete-auction", receipts::dueAuctionCompletion, receipts::completeAuction);
    }

    private void step(String name, Supplier<List<Long>> due, LongPredicate action) {
        List<Long> ids;
        try {
            ids = due.get();
        } catch (RuntimeException ex) {
            log.warn("Order lifecycle step {} could not list orders; will retry", name, ex);
            return;
        }
        for (Long id : ids) {
            try {
                action.test(id);
            } catch (RuntimeException ex) {
                log.warn("Order lifecycle step {} failed for order {}; will retry", name, id, ex);
            }
        }
    }
}
