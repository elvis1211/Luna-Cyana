package com.nexus.backend.staffops;

import com.nexus.backend.staffops.common.Ops;
import com.nexus.backend.staffops.common.OpsSettings;
import com.nexus.backend.staffops.common.OpsTasks;
import com.nexus.backend.task.TaskTypes;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Sinh việc cho các nhóm Staff từ nghiệp vụ có sẵn (SCRUM-553) và thông báo cho Staff (SCRUM-558), chạy định kỳ.
 * Không sửa luồng thanh toán / StaffTaskService: quét dữ liệu và ghi một lần nhờ ràng buộc UNIQUE (chạy lặp an toàn, Sprint 5 mục 8).
 * <ul>
 *   <li>Đơn đã thanh toán → kiện xuất kho READY + task OUTBOUND_DISPATCH (OPERATIONS)</li>
 *   <li>Đơn đã giao → khoản giải ngân NOT_ELIGIBLE; hết thời gian giữ tiền, không khiếu nại, COD đã đối soát → ELIGIBLE + task PAYOUT_APPROVAL (FINANCE)</li>
 *   <li>Phiên ký gửi kết thúc không có người thắng / bị huỷ → hồ sơ UNSOLD</li>
 *   <li>Người thắng thanh toán VNPAY lỗi → sự cố chờ FINANCE xác minh</li>
 *   <li>Thông báo: được giao task, bị thu hồi task, hết hạn giữ task, task sắp hết hạn giữ</li>
 * </ul>
 * Ký gửi mới (AUCTION), đơn gửi kho (OPERATIONS) và khiếu nại (SUPPORT) mở task ngay trong luồng tạo (ConsignmentService, ComplaintService).
 */
@Component
@ConditionalOnProperty(name = "app.ops.generator.enabled", havingValue = "true", matchIfMissing = true)
public class StaffWorkGenerator {

    private static final Logger log = LoggerFactory.getLogger(StaffWorkGenerator.class);

    private final JdbcTemplate jdbc;
    private final OpsTasks tasks;
    private final OpsSettings settings;
    private final TransactionTemplate tx;

    public StaffWorkGenerator(com.nexus.backend.staffops.common.OpsJdbc opsJdbc, OpsTasks tasks, OpsSettings settings, TransactionTemplate tx) {
        this.jdbc = opsJdbc.template();
        this.tasks = tasks;
        this.settings = settings;
        this.tx = tx;
    }

    @Scheduled(fixedDelayString = "${app.ops.generator.interval:60s}", initialDelayString = "${app.ops.generator.initial-delay:30s}")
    public void run() {
        step("outbound", this::outbound);
        step("payouts", this::payouts);
        step("unsold", this::unsold);
        step("incidents", this::incidents);
        step("notifications", this::notifications);
    }

    /** Mỗi bước một transaction: lỗi một bước không chặn các bước khác, lần chạy sau thử lại */
    private void step(String name, Runnable body) {
        try {
            tx.executeWithoutResult(s -> body.run());
        } catch (RuntimeException ex) {
            log.warn("Staff work generator step {} failed; will retry next run", name, ex);
        }
    }

    void outbound() {
        List<Long> orders = jdbc.queryForList("""
                select o.order_id from commerce.orders o
                where o.order_status in ('PAID', 'PROCESSING')
                  and not exists (select 1 from ops.outbound_package p where p.order_id = o.order_id)
                order by o.order_id limit 200""", Long.class);
        for (Long order : orders) {
            Long id = jdbc.query("""
                    insert into ops.outbound_package (order_id, status, seal_code) values (?, 'READY', ?)
                    on conflict (order_id) do nothing returning outbound_id""", (rs, i) -> rs.getLong(1),
                    order, "SL-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase()).stream().findFirst().orElse(null);
            if (id != null) {
                tasks.open(TaskTypes.OUTBOUND_DISPATCH, "OUTBOUND", id, settings.slaOutbound);
            }
        }
    }

    void payouts() {
        // Một khoản cho mỗi (đơn, người bán) khi đơn đã giao
        jdbc.update("""
                insert into commerce.payout (order_id, seller_id, source, product_name, gross_amount, commission_rate, platform_fee, net_amount,
                                             payment_method, delivered_at, eligible_at, status)
                select x.order_id, x.seller_id, x.source, x.product_name, x.gross, x.rate, round(x.gross * x.rate, 0),
                       x.gross - round(x.gross * x.rate, 0), x.method, x.delivered_at, x.delivered_at + ? * interval '1 second', 'NOT_ELIGIBLE'
                from (
                    select o.order_id, i.user_id as seller_id,
                           case when bool_or(s.auction_id is not null) then 'AUCTION' else 'DIRECT_SALE' end as source,
                           min(p.product_name) || case when count(*) > 1 then ' (+' || (count(*) - 1) || ')' else '' end as product_name,
                           sum(op.unit_price * coalesce(op.quantity, 1)) as gross,
                           case when bool_or(s.auction_id is not null) then ?::numeric else ?::numeric end as rate,
                           case when exists (select 1 from commerce.payment pm join commerce.payment_method mt on mt.method_id = pm.method_id
                                             where pm.order_id = o.order_id and mt.provider_code = 'COD') then 'COD' else 'WALLET' end as method,
                           (select max(sh.delivered_at) from logistics.shipment sh where sh.order_id = o.order_id) as delivered_at
                    from commerce.orders o
                    join trading.order_product op on op.order_id = o.order_id
                    join catalog.product p on p.product_id = op.product_id
                    join catalog.inventory i on i.inventory_id = coalesce(op.inventory_id,
                         (select min(ii.inventory_id) from catalog.inventory ii where ii.product_id = op.product_id))
                    left join commerce.auction_settlement s on s.order_id = o.order_id and s.product_id = op.product_id
                    where o.order_status in ('DELIVERED', 'COMPLETED')
                      and exists (select 1 from logistics.shipment sh where sh.order_id = o.order_id and sh.delivered_at is not null)
                    group by o.order_id, i.user_id
                ) x
                on conflict (order_id, seller_id) do nothing""",
                settings.payoutHold.toSeconds(), settings.commissionAuction, settings.commissionDirect);
        // Đủ điều kiện: hết thời gian giữ tiền, không có khiếu nại đang mở, COD đã đối soát
        List<Long> eligible = jdbc.queryForList("""
                update commerce.payout py set status = 'ELIGIBLE'
                where py.status = 'NOT_ELIGIBLE' and py.eligible_at <= now()
                  and not exists (select 1 from ops.complaint c where c.order_id = py.order_id and c.status in ('NEW', 'AWAITING_RETURN'))
                  and (py.payment_method <> 'COD' or exists (select 1 from commerce.cod_reconciliation r where r.order_id = py.order_id))
                returning py.payout_id""", Long.class);
        for (Long id : eligible) {
            tasks.open(TaskTypes.PAYOUT_APPROVAL, "PAYOUT", id, settings.slaPayout);
        }
    }

    void unsold() {
        jdbc.update("""
                update ops.consignment c set status = 'UNSOLD', updated_at = now()
                from auction.auction a
                where a.auction_id = c.auction_id and c.status = 'SCHEDULED'
                  and ((a.status = 'ENDED' and a.winner_id is null) or a.status = 'CANCELLED')""");
    }

    void incidents() {
        jdbc.update("""
                insert into commerce.payment_incident (auction_id, winner_id, status)
                select a.auction_id, a.winner_id, 'PENDING' from auction.auction a
                where a.status = 'ENDED' and a.winner_id is not null and a.settlement_status is null
                  and not exists (select 1 from commerce.auction_settlement s where s.auction_id = a.auction_id)
                  and exists (select 1 from commerce.vnpay_attempt v where v.user_id = a.winner_id
                              and v.created_at >= coalesce(a.closed_at, a.end_time) and v.state not in ('PENDING', 'PAID', 'SUCCESS'))
                on conflict (auction_id) do nothing""");
    }

    void notifications() {
        OffsetDateTime since = Ops.now().minusDays(7);
        // Được giao lại task (Admin) → người nhận mới
        jdbc.update("""
                insert into ops.staff_notification (user_id, kind, title, body, link, source_key)
                select u.user_id, 'TASK_ASSIGNED', 'Bạn được giao một task', 'Admin giao cho bạn task ' || l.target_id || coalesce('. Lý do: ' || l.reason, ''),
                       '/staff/home', 'audit:' || l.audit_id
                from audit.audit_log l
                join identity.users u on 'USR-' || lpad(u.user_id::text, 3, '0') = l.after_data ->> 'assignee_id'
                                      or u.user_id::text = l.after_data ->> 'assignee_id'
                where l.action = 'TASK_REASSIGNED' and l.created_at >= ?
                on conflict (source_key) do nothing""", since);
        // Bị thu hồi task (Admin) hoặc hết hạn giữ task → người giữ trước đó
        jdbc.update("""
                insert into ops.staff_notification (user_id, kind, title, body, link, source_key)
                select u.user_id,
                       case when l.action = 'TASK_LEASE_EXPIRED' then 'TASK_LEASE_EXPIRED' else 'TASK_REVOKED' end,
                       case when l.action = 'TASK_LEASE_EXPIRED' then 'Task đã hết hạn giữ' else 'Task của bạn đã bị thu hồi' end,
                       'Task ' || l.target_id || case when l.action = 'TASK_LEASE_EXPIRED' then ' đã trở về hàng đợi chung.'
                                                      else ' đã được Admin trả về hàng đợi' || coalesce('. Lý do: ' || l.reason, '.') end,
                       '/staff/home', 'audit:' || l.audit_id
                from audit.audit_log l
                join identity.users u on 'USR-' || lpad(u.user_id::text, 3, '0') = l.before_data ->> 'assignee_id'
                                      or u.user_id::text = l.before_data ->> 'assignee_id'
                where l.created_at >= ?
                  and (l.action = 'TASK_LEASE_EXPIRED' or (l.action = 'TASK_RELEASED' and l.after_data ->> 'released_by' = 'ADMIN'))
                on conflict (source_key) do nothing""", since);
        // Task sắp hết hạn giữ
        jdbc.update("""
                insert into ops.staff_notification (user_id, kind, title, body, link, source_key)
                select t.assignee_id, 'TASK_LEASE_EXPIRING', 'Task sắp hết hạn giữ',
                       'Task TSK-' || lpad(t.task_id::text, 3, '0') || ' sẽ hết hạn giữ lúc '
                           || to_char(t.lease_expires_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM') || '. Hoàn tất hoặc trả task trước khi hết hạn.',
                       '/staff/home', 'lease:' || t.task_id || ':' || extract(epoch from t.lease_expires_at)::bigint
                from ops.staff_task t
                where t.status = 'IN_PROGRESS' and t.lease_expires_at is not null
                  and t.lease_expires_at > now() and t.lease_expires_at <= now() + ? * interval '1 second'
                on conflict (source_key) do nothing""", settings.leaseWarning.toSeconds());
    }

    /** Cho test: chạy một lần ngay */
    public void runOnce() {
        run();
    }
}
