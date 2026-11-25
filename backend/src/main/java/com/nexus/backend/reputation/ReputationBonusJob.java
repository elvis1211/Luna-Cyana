package com.nexus.backend.reputation;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * +2 điểm cho Buyer và Seller của mỗi đơn đã giao thành công và qua 7 ngày không có Return (BR-REP-01, mục 8.1),
 * áp dụng cả đơn đấu giá. Tối đa 10 điểm mỗi ngày cho một tài khoản/vai trò: phần vượt để sang ngày sau.
 * Mỗi (đơn, người, vai trò) xét đúng một lần nhờ identity.reputation_award; điểm đã ở trần 100 thì ghi 0 điểm.
 */
@Component
@ConditionalOnProperty(name = "app.reputation.bonus-job.enabled", havingValue = "true", matchIfMissing = true)
public class ReputationBonusJob {

    private static final Logger log = LoggerFactory.getLogger(ReputationBonusJob.class);
    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    static final String REASON = "Đơn hoàn tất, qua 7 ngày không có yêu cầu trả hàng";

    record Candidate(long orderId, long userId, ReputationRole role) {}

    private final JdbcTemplate jdbc;
    private final ReputationService reputation;
    private final TransactionTemplate tx;

    public ReputationBonusJob(JdbcTemplate jdbc, ReputationService reputation, TransactionTemplate tx) {
        this.jdbc = jdbc;
        this.reputation = reputation;
        this.tx = tx;
    }

    @Scheduled(fixedDelayString = "${app.reputation.bonus-job.interval:10m}", initialDelayString = "${app.reputation.bonus-job.initial-delay:60s}")
    public void run() {
        int awarded = 0;
        for (Candidate c : candidates()) {
            try {
                Integer points = tx.execute(s -> award(c));
                awarded += points == null ? 0 : points;
            } catch (RuntimeException ex) {
                log.warn("Reputation bonus failed for order {} user {} {}; will retry", c.orderId(), c.userId(), c.role(), ex);
            }
        }
        if (awarded > 0) {
            log.info("Reputation completion bonus: +{} points awarded", awarded);
        }
    }

    /** Đơn đã giao ít nhất 7 ngày (hoặc Buyer đã xác nhận đã nhận hàng), chưa từng có khiếu nại/Return, chưa xét cho người này */
    List<Candidate> candidates() {
        long seconds = reputation.policy().completionAfter().toSeconds();
        return jdbc.query("""
                with done as (
                    select o.order_id, o.user_id as buyer_id
                    from commerce.orders o
                    join logistics.shipment sh on sh.order_id = o.order_id
                    where o.order_status not in ('CANCELLED', 'FAILED', 'EXPIRED', 'RETURNED', 'RETURNING', 'RETURN_REQUESTED')
                      and not exists (select 1 from ops.complaint c where c.order_id = o.order_id)
                    group by o.order_id, o.user_id
                    having bool_and(sh.delivered_at is not null)
                       and (max(sh.delivered_at) <= now() - ? * interval '1 second'
                            -- Buyer đã xác nhận đã nhận hàng: không còn Return nên xét ngay
                            or bool_or(o.receipt_confirmed_at is not null))
                ), people as (
                    select d.order_id, d.buyer_id as user_id, 'BUYER' as role from done d
                    union
                    select d.order_id, i.user_id, 'SELLER'
                    from done d
                    join trading.order_product op on op.order_id = d.order_id
                    join catalog.inventory i on i.inventory_id = coalesce(op.inventory_id,
                         (select min(ii.inventory_id) from catalog.inventory ii where ii.product_id = op.product_id))
                )
                select p.* from people p
                where not exists (select 1 from identity.reputation_award a
                                  where a.order_id = p.order_id and a.user_id = p.user_id and a.role = p.role)
                order by p.order_id
                limit 500""", (rs, i) -> new Candidate(rs.getLong("order_id"), rs.getLong("user_id"),
                ReputationRole.valueOf(rs.getString("role"))), seconds);
    }

    /** @return số điểm đã cộng (0 khi chạm trần), null khi đã đủ 10 điểm hôm nay (để ngày sau xét lại) */
    Integer award(Candidate c) {
        ReputationPolicy policy = reputation.policy();
        OffsetDateTime today = OffsetDateTime.now(VN).toLocalDate().atStartOfDay(VN).toOffsetDateTime();
        // Khoá dòng điểm của vai trò để hai lượt job song song không vượt trần 10 điểm/ngày
        jdbc.query("select 1 from identity.reputation_score where user_id = ? and role = ? for update",
                (rs, i) -> 1, c.userId(), c.role().name());
        Integer used = jdbc.queryForObject("""
                select coalesce(sum(awarded_points), 0) from identity.reputation_award
                where user_id = ? and role = ? and awarded_at >= ?""", Integer.class, c.userId(), c.role().name(), today);
        int bonus = policy.completionBonus();
        if (used != null && used + bonus > policy.dailyBonusCap()) {
            return null;
        }
        String orderRef = PublicId.format("ORD", c.orderId());
        Long historyId = null;
        int points = 0;
        try {
            ReputationService.ChangeResult r = reputation.changeScore(c.userId(), c.role(), bonus, REASON, "ORDER", orderRef,
                    "order-completed:" + c.orderId() + ":" + c.role().name());
            if (r.history() != null) {
                historyId = PublicId.parse("REP", r.history().historyId());
                points = r.history().delta();
            }
        } catch (ApiException ex) {
            // Tài khoản không còn vai trò này: đánh dấu đã xét để không lặp lại
            log.info("Skip reputation bonus for user {} {}: {}", c.userId(), c.role(), ex.getMessage());
        }
        jdbc.update("""
                insert into identity.reputation_award (order_id, user_id, role, awarded_points, history_id) values (?, ?, ?, ?, ?)
                on conflict do nothing""", c.orderId(), c.userId(), c.role().name(), points, historyId);
        return points;
    }
}
