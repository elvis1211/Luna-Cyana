package com.nexus.backend.staffops.support;

import com.nexus.backend.staffops.common.OpsJdbc;
import com.nexus.backend.staffops.common.OpsSettings;
import com.nexus.backend.staffops.common.OpsTasks;
import com.nexus.backend.task.TaskTypes;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Independent Support work for carrier compensation; returns and refunds keep their own tasks. */
@Component
public class GhnClaimTasks {
    public static final String REF_TYPE = "GHN_CLAIM";
    private final JdbcTemplate jdbc;
    private final OpsTasks tasks;
    private final OpsSettings settings;
    private final boolean scheduledEnabled;

    public GhnClaimTasks(OpsJdbc jdbc, OpsTasks tasks, OpsSettings settings,
            @Value("${app.ops.generator.enabled:true}") boolean scheduledEnabled) {
        this.jdbc = jdbc.template(); this.tasks = tasks; this.settings = settings; this.scheduledEnabled = scheduledEnabled;
    }

    @Scheduled(fixedDelayString = "${app.ops.generator.interval:60s}", initialDelayString = "${app.ops.generator.initial-delay:30s}")
    @Transactional
    public void recoverEligible() {
        if (scheduledEnabled) openEligible(null);
    }

    @Transactional
    public void openEligible(Long complaintId) {
        for (Long id : jdbc.queryForList("""
                select c.complaint_id from ops.complaint c
                where c.ghn_claim_status in ('FILED','IN_REVIEW','APPROVED')
                  and (cast(? as bigint) is null or c.complaint_id=?)
                  and not exists(select 1 from ops.staff_task t where t.task_type='GHN_CLAIM_REVIEW'
                      and t.ref_type='GHN_CLAIM' and t.ref_id=c.complaint_id and t.status in ('OPEN','IN_PROGRESS'))
                order by c.complaint_id for update of c skip locked
                """, Long.class, complaintId, complaintId)) {
            tasks.open(TaskTypes.GHN_CLAIM_REVIEW, REF_TYPE, id, settings.slaSupport);
        }
    }
}
