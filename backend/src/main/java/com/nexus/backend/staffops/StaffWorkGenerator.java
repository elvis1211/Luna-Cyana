package com.nexus.backend.staffops;

import com.nexus.backend.cart.repository.AuctionForfeitureRepository;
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
    private final com.nexus.backend.task.config.TaskLeaseProperties taskProperties;

    public StaffWorkGenerator(com.nexus.backend.staffops.common.OpsJdbc opsJdbc, OpsTasks tasks, OpsSettings settings, TransactionTemplate tx,
                              com.nexus.backend.task.config.TaskLeaseProperties taskProperties) {
        this.jdbc = opsJdbc.template();
        this.tasks = tasks;
        this.settings = settings;
        this.tx = tx;
        this.taskProperties = taskProperties;
    }

    @Scheduled(fixedDelayString = "${app.ops.generator.interval:60s}", initialDelayString = "${app.ops.generator.initial-delay:30s}")
    public void run() {
        step("outbound", this::outbound);
        step("payouts", this::payouts);
        step("unsold", this::unsold);
        step("incidents", this::incidents);
        step("notifications", this::notifications);
        step("taskAlerts", this::taskAlerts);
        step("returns", this::returns);
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.backend.staffops.support.ComplaintService complaints;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.backend.staffops.support.ReturnSettlementService returnSettlement;

    /** Return quá hạn gửi trả tự đóng (mục 7.2 bước 3); trừ các khoản Seller phải chịu còn OPEN vào khoản giải ngân mới */
    void returns() {
        if (complaints != null) {
            complaints.closeExpired();
        }
        if (returnSettlement != null) {
            returnSettlement.settleCharges(null);
        }
    }

    /**
     * Thông báo hàng đợi task theo đặc tả v0.8 mục 9.3, 9.4 (BR-TASK-02):
     * task mới trong nhóm và task sắp quá SLA cho Staff; task ở hàng không có lease mà 24 giờ không có thao tác thì báo Admin.
     * source_key giữ mỗi sự kiện chỉ báo một lần dù job chạy lặp.
     */
    /** Nhãn tiếng Việt cho loại task / hàng đợi trong nội dung thông báo (không hiện mã kỹ thuật cho Staff) */
    private static final String TYPE_LABEL_SQL = com.nexus.backend.task.TaskTypes.sqlLabel("t.task_type", com.nexus.backend.task.TaskTypes.TYPE_LABEL, "task");
    private static final String QUEUE_LABEL_SQL = com.nexus.backend.task.TaskTypes.sqlLabel("upper(t.queue)", com.nexus.backend.task.TaskTypes.QUEUE_LABEL, "của nhóm");

    void taskAlerts() {
        // Task mới trong nhóm → thành viên nhóm có quyền nhận task, tài khoản không bị khoá
        jdbc.update("""
                insert into ops.staff_notification (user_id, kind, title, body, link, source_key)
                select m.user_id, 'TASK_NEW', 'Có task mới trong nhóm',
                       'Task TSK-' || lpad(t.task_id::text, greatest(3, length(t.task_id::text)), '0') || ' · ' || {TYPE} || ' vừa vào hàng đợi ' || {QUEUE} || '.',
                       '/staff/home', 'task-new:' || t.task_id || ':' || m.user_id
                from ops.staff_task t
                join identity.staff_group_member m on m.group_code = t.queue
                join identity.users u on u.user_id = m.user_id and not u.is_locked
                where t.status = 'OPEN' and t.created_at >= now() - interval '1 day'
                  and exists (select 1 from identity.group_permission gp join identity.permission p on p.permission_id = gp.permission_id
                              where gp.group_code = m.group_code and p.code = 'TASK.CLAIM')
                on conflict (source_key) do nothing""".replace("{TYPE}", TYPE_LABEL_SQL).replace("{QUEUE}", QUEUE_LABEL_SQL));
        // Task sắp quá SLA → người đang giữ; task chưa ai nhận → cả nhóm
        jdbc.update("""
                insert into ops.staff_notification (user_id, kind, title, body, link, source_key)
                select x.user_id, 'TASK_SLA_WARNING', 'Task sắp quá hạn xử lý',
                       'Task TSK-' || lpad(x.task_id::text, greatest(3, length(x.task_id::text)), '0') || ' hết hạn SLA lúc '
                           || to_char(x.sla_due_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM') || '.',
                       '/staff/home', 'sla:' || x.task_id || ':' || x.user_id || ':' || extract(epoch from x.sla_due_at)::bigint
                from (
                    select t.task_id, t.sla_due_at, t.assignee_id as user_id from ops.staff_task t
                    where t.status = 'IN_PROGRESS'
                      and t.sla_due_at > now() and t.sla_due_at <= now() + ? * interval '1 second'
                    union
                    select t.task_id, t.sla_due_at, m.user_id from ops.staff_task t
                    join identity.staff_group_member m on m.group_code = t.queue
                    join identity.users u on u.user_id = m.user_id and not u.is_locked
                    where t.status = 'OPEN'
                      and t.sla_due_at > now() and t.sla_due_at <= now() + ? * interval '1 second'
                ) x
                on conflict (source_key) do nothing""", settings.slaWarning.toSeconds(), settings.slaWarning.toSeconds());
        // S02 (quyết định 28/11/2026): task chưa ai nhận đã quá SLA -> mọi Admin; mỗi task / mỗi hạn SLA báo một lần.
        // Quét mọi task OPEN đã quá hạn (không chỉ khung sắp hạn) nên job dừng qua mốc vẫn bắt được backlog.
        jdbc.update("""
                insert into ops.staff_notification (user_id, kind, title, body, link, source_key)
                select a.user_id, 'TASK_OVERDUE', 'Task chưa ai nhận đã quá hạn',
                       'Task TSK-' || lpad(t.task_id::text, greatest(3, length(t.task_id::text)), '0') || ' (hàng đợi ' || {QUEUE}
                           || ') chưa có người nhận, quá hạn SLA từ '
                           || to_char(t.sla_due_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM') || '. Giao cho nhân viên trong nhóm.',
                       '/admin/tasks?queue=' || upper(t.queue),
                       'task-overdue:' || t.task_id || ':' || extract(epoch from t.sla_due_at)::bigint || ':' || a.user_id
                from ops.staff_task t
                cross join (select ru.user_id from identity.role_user ru join identity.role r using (role_id)
                            where upper(r.role_name) = 'ADMIN') a
                where t.status = 'OPEN' and t.sla_due_at is not null and t.sla_due_at <= now()
                on conflict (source_key) do nothing""".replace("{QUEUE}", QUEUE_LABEL_SQL));
        // Task ở hàng có giới hạn (không lease) mà không có thao tác quá idleAlertAfter → mọi Admin; mỗi đợt im lặng báo một lần
        List<String> unlimited = taskProperties.getUnlimitedQueues().stream().map(q -> q.toUpperCase(java.util.Locale.ROOT)).toList();
        jdbc.update("""
                insert into ops.staff_notification (user_id, kind, title, body, link, source_key)
                select a.user_id, 'TASK_IDLE', 'Task không có thao tác quá 24 giờ',
                       'Task TSK-' || lpad(t.task_id::text, greatest(3, length(t.task_id::text)), '0') || ' (hàng đợi ' || {QUEUE} || ') do '
                           || coalesce(p.full_name, s.user_name) || ' giữ, không có thao tác từ '
                           || to_char(coalesce(t.last_activity_at, t.claimed_at) at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM')
                           || '. Thu hồi hoặc giao lại nếu cần.',
                       '/admin/tasks?queue=' || upper(t.queue), 'task-idle:' || t.task_id || ':' || extract(epoch from coalesce(t.last_activity_at, t.claimed_at))::bigint
                           || ':' || a.user_id
                from ops.staff_task t
                join identity.users s on s.user_id = t.assignee_id left join identity.profile p on p.user_id = t.assignee_id
                cross join (select ru.user_id from identity.role_user ru join identity.role r using (role_id)
                            where upper(r.role_name) = 'ADMIN') a
                where t.status = 'IN_PROGRESS' and t.lease_expires_at is null
                  and upper(t.queue) <> all (?::text[])
                  and coalesce(t.last_activity_at, t.claimed_at) <= now() - ? * interval '1 second'
                on conflict (source_key) do nothing""".replace("{QUEUE}", QUEUE_LABEL_SQL),
                unlimited.toArray(new String[0]), taskProperties.getIdleAlertAfter().toSeconds());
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
                select x.order_id, x.seller_id, x.source, x.product_name, x.gross, x.rate, x.fee,
                       greatest(x.gross - x.fee, 0), x.method, x.delivered_at,
                       -- Buyer xác nhận đã nhận hàng thì không chờ thời gian giữ tiền (đã bỏ quyền Return)
                       coalesce(x.receipt_at, x.delivered_at + ? * interval '1 second'), 'NOT_ELIGIBLE'
                from (
                  select y.*,
                         -- Mua trên sàn: phí 6% + 3.000đ đã chốt trên đơn lúc đặt (BR-FP-02); đấu giá: hoa hồng 6% giá chốt (BR-FEE-04)
                         case when y.source = 'DIRECT_SALE' and y.order_fee > 0 then y.order_fee else round(y.gross * y.rate, 0) end as fee
                  from (
                    select o.order_id, i.user_id as seller_id,
                           case when bool_or(s.auction_id is not null) then 'AUCTION' else 'DIRECT_SALE' end as source,
                           min(p.product_name) || case when count(*) > 1 then ' (+' || (count(*) - 1) || ')' else '' end as product_name,
                           -- Trừ phần đã hoàn cho Buyer theo Return (mục 7.6)
                           sum(op.unit_price * greatest(coalesce(op.quantity, 1) - coalesce((select sum(c.quantity) from ops.complaint c
                               where c.order_id = op.order_id and c.product_id = op.product_id and c.status = 'REFUNDED'), 0), 0)) as gross,
                           case when bool_or(s.auction_id is not null) then ?::numeric else ?::numeric end as rate,
                           case when exists (select 1 from commerce.payment pm join commerce.payment_method mt on mt.method_id = pm.method_id
                                             where pm.order_id = o.order_id and mt.provider_code = 'COD') then 'COD' else 'WALLET' end as method,
                           (select max(sh.delivered_at) from logistics.shipment sh where sh.order_id = o.order_id) as delivered_at,
                           max(o.platform_fee) as order_fee,
                           max(o.receipt_confirmed_at) as receipt_at
                    from commerce.orders o
                    join trading.order_product op on op.order_id = o.order_id
                    join catalog.product p on p.product_id = op.product_id
                    join catalog.inventory i on i.inventory_id = coalesce(op.inventory_id,
                         (select min(ii.inventory_id) from catalog.inventory ii where ii.product_id = op.product_id))
                    left join commerce.auction_settlement s on s.order_id = o.order_id and s.product_id = op.product_id
                    where o.order_status in ('DELIVERED', 'COMPLETED', 'RETURN_REQUESTED')
                      and exists (select 1 from logistics.shipment sh where sh.order_id = o.order_id and sh.delivered_at is not null)
                    group by o.order_id, i.user_id
                  ) y
                ) x
                on conflict (order_id, seller_id) do nothing""",
                settings.payoutHold.toSeconds(), settings.commissionAuction, settings.commissionDirect);
        // Đủ điều kiện: hết thời gian giữ tiền, không có khiếu nại đang mở, COD đã đối soát
        List<Long> eligible = jdbc.queryForList("""
                update commerce.payout py set status = 'ELIGIBLE'
                where py.status = 'NOT_ELIGIBLE' and %s
                returning py.payout_id""".formatted(com.nexus.backend.staffops.finance.PayoutEligibility.SQL), Long.class);
        for (Long id : eligible) {
            tasks.open(TaskTypes.PAYOUT_APPROVAL, "PAYOUT", id, settings.slaPayout);
        }
    }

    /**
     * Phiên kết thúc không bán được (UNSOLD) hoặc Winner bùng (NOT_COMPLETED, v0.8 mục 6.7): hồ sơ chờ Seller quyết định
     * tái đấu giá hay đóng; mở task AUCTION "hỏi Seller" (RELIST_INQUIRY) cho mỗi hồ sơ vừa chuyển trạng thái.
     */
    void unsold() {
        List<Long> changed = new java.util.ArrayList<>(jdbc.queryForList("""
                update ops.consignment c set status = 'UNSOLD', updated_at = now()
                from auction.auction a
                where a.auction_id = c.auction_id and c.status = 'SCHEDULED'
                  and ((a.status = 'ENDED' and a.winner_id is null) or a.status in ('UNSOLD', 'CANCELLED'))
                returning c.consignment_id""", Long.class));
        changed.addAll(jdbc.queryForList("""
                update ops.consignment c set status = 'NOT_COMPLETED', updated_at = now()
                from auction.auction a
                where a.auction_id = c.auction_id and c.status = 'SCHEDULED'
                  and a.status = 'ENDED' and a.winner_id is not null and a.settlement_status = 'NOT_COMPLETED'
                returning c.consignment_id""", Long.class));
        for (Long id : changed) {
            tasks.open(TaskTypes.RELIST_INQUIRY, "CONSIGNMENT", id, settings.slaConsignment);
        }
    }

    void incidents() {
        jdbc.update("""
                insert into commerce.payment_incident (auction_id, winner_id, status)
                select a.auction_id, a.winner_id, 'PENDING' from auction.auction a
                where a.status = 'ENDED' and a.winner_id is not null and a.settlement_status is null
                  and not exists (select 1 from commerce.auction_settlement s where s.auction_id = a.auction_id)
                  and %s
                on conflict (auction_id) do nothing""".formatted(AuctionForfeitureRepository.WINNER_GATEWAY_FAILURE));
    }

    void notifications() {
        OffsetDateTime since = Ops.now().minusDays(7);
        // Được giao lại task (Admin) → người nhận mới
        jdbc.update("""
                insert into ops.staff_notification (user_id, kind, title, body, link, source_key)
                select u.user_id, 'TASK_ASSIGNED', 'Bạn được giao một task', 'Admin giao cho bạn task ' || l.target_id || coalesce('. Lý do: ' || l.reason, ''),
                       '/staff/home', 'audit:' || l.audit_id
                from audit.audit_log l
                join identity.users u on 'USR-' || lpad(u.user_id::text, greatest(3, length(u.user_id::text)), '0') = l.after_data ->> 'assignee_id'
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
                join identity.users u on 'USR-' || lpad(u.user_id::text, greatest(3, length(u.user_id::text)), '0') = l.before_data ->> 'assignee_id'
                                      or u.user_id::text = l.before_data ->> 'assignee_id'
                where l.created_at >= ?
                  and (l.action = 'TASK_LEASE_EXPIRED' or (l.action = 'TASK_RELEASED' and l.after_data ->> 'released_by' = 'ADMIN'))
                on conflict (source_key) do nothing""", since);
        // Task sắp hết hạn giữ
        jdbc.update("""
                insert into ops.staff_notification (user_id, kind, title, body, link, source_key)
                select t.assignee_id, 'TASK_LEASE_EXPIRING', 'Task sắp hết hạn giữ',
                       'Task TSK-' || lpad(t.task_id::text, greatest(3, length(t.task_id::text)), '0') || ' sẽ hết hạn giữ lúc '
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
