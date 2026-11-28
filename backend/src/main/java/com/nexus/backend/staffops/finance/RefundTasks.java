package com.nexus.backend.staffops.finance;

import com.nexus.backend.staffops.common.OpsJdbc;
import com.nexus.backend.staffops.common.OpsTasks;
import com.nexus.backend.task.TaskTypes;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** One Finance task per eligible return, including returns received before this version was deployed. */
@Component
public class RefundTasks {
    private final JdbcTemplate jdbc;
    private final OpsTasks tasks;
    private final boolean scheduledEnabled;

    private final com.nexus.backend.staffops.common.OpsSettings settings;

    public RefundTasks(OpsJdbc jdbc, OpsTasks tasks, com.nexus.backend.staffops.common.OpsSettings settings,
                       @Value("${app.ops.generator.enabled:true}") boolean scheduledEnabled) {
        this.jdbc = jdbc.template();
        this.tasks = tasks;
        this.settings = settings;
        this.scheduledEnabled = scheduledEnabled;
    }

    @Scheduled(fixedDelayString = "${app.ops.generator.interval:60s}", initialDelayString = "${app.ops.generator.initial-delay:30s}")
    @Transactional
    public void recoverEligible() {
        if (!scheduledEnabled) return;
        openEligible(null);
        openSellerSilent();
        for (Long id : jdbc.queryForList("""
                select complaint_id from ops.complaint where status='AWAITING_RETURN'
                  and return_to='SELLER' and returned_at is not null and return_condition_ok=false
                """, Long.class)) {
            tasks.open(TaskTypes.RETURN_REVIEW, "COMPLAINT", id, Duration.ofHours(24));
        }
    }

    /**
     * O01: hàng trả về Seller, Buyer đã báo gửi quá returnSellerConfirmWithin mà Seller chưa xác nhận đã nhận -> RETURN_REVIEW cho
     * Support (Support chốt REFUND/REJECT có kiểm tra, không tự coi là Seller đã nhận). Task đang mở thì không mở thêm.
     */
    @Transactional
    public void openSellerSilent() {
        for (Long id : jdbc.queryForList("""
                select complaint_id from ops.complaint where status = 'AWAITING_RETURN' and return_to = 'SELLER'
                  and returned_at is null and shipped_back_at is not null and shipped_back_at <= now() - ? * interval '1 second'
                """, Long.class, settings.returnSellerConfirmWithin.toSeconds())) {
            tasks.open(TaskTypes.RETURN_REVIEW, "COMPLAINT", id, settings.slaSupport);
        }
    }

    @Transactional
    public void openEligible(Long complaintId) {
        for (Long id : jdbc.queryForList("""
                select c.complaint_id from ops.complaint c
                left join ops.return_package r on r.complaint_id = c.complaint_id
                where c.status = 'AWAITING_RETURN' and (cast(? as bigint) is null or c.complaint_id = ?)
                  and ((c.return_to = 'SELLER' and c.returned_at is not null and c.return_condition_ok)
                       or (c.return_to = 'WAREHOUSE' and r.stage = 'COMPLETED' and r.resolution <> 'ESCALATED'))
                  and not exists(select 1 from commerce.complaint_refund f where f.complaint_id = c.complaint_id)
                """, Long.class, complaintId, complaintId)) {
            tasks.open(TaskTypes.REFUND_APPROVAL, "COMPLAINT", id, Duration.ofHours(24));
        }
    }
}
