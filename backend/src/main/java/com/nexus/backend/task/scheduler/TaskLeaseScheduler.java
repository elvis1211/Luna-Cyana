package com.nexus.backend.task.scheduler;

import com.nexus.backend.task.service.StaffTaskService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Mỗi 60 giây trả các task hết lease về OPEN (S-03, AC-02). Chỉ hàng có lease (REVIEW) mới có task hết hạn.
 * Không tự duyệt hay từ chối gì.
 */
@Slf4j
@Component
public class TaskLeaseScheduler {

    private final StaffTaskService staffTaskService;

    public TaskLeaseScheduler(StaffTaskService staffTaskService) {
        this.staffTaskService = staffTaskService;
    }

    @Scheduled(fixedDelayString = "${app.task.lease-check-interval-ms:60000}", initialDelay = 15000)
    public void releaseExpiredLeases() {
        try {
            int released;
            do {
                released = staffTaskService.expireLeases();
                if (released > 0) {
                    log.info("Returned {} staff task(s) with expired lease to OPEN", released);
                }
            } while (released >= 100);
        } catch (Exception e) {
            log.error("Staff task lease expiry failed; will retry next run", e);
        }
    }
}
