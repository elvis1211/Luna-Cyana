package com.nexus.backend.auction.service;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.BidIncrements;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Read-only operational snapshot. Null means unavailable, never a measured zero. */
@Service
public class StaffAuctionDashboardService {
    private final JdbcTemplate jdbc;
    private final BidAnomalyDetector anomalies;

    public StaffAuctionDashboardService(JdbcTemplate jdbc, BidAnomalyDetector anomalies) {
        this.jdbc = jdbc;
        this.anomalies = anomalies;
    }

    @Transactional(readOnly = true, isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public Map<String, Object> get(String range) {
        if (!List.of("TODAY", "LAST_7_DAYS").contains(range)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid range (expected TODAY or LAST_7_DAYS)");
        }
        OffsetDateTime now = OffsetDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"));
        List<Map<String, Object>> sessions = jdbc.query("""
                select a.auction_id, p.product_name, c.category_name, a.end_time, a.bid_increment_percent,
                       a.start_price,
                       (select count(*) from trading.bid b where b.auction_id = a.auction_id
                           and b.status = 'VALID') as bid_count,
                       coalesce((select max(b.bid_amount) from trading.bid b
                           where b.auction_id = a.auction_id and b.status = 'VALID'), a.start_price) as current_price,
                       (select i.image_url from catalog.product_image i where i.product_id = p.product_id
                           order by i.is_primary desc, i.display_order, i.image_id limit 1) as image_url
                from auction.auction a
                join catalog.product p on p.product_id = a.product_id
                join catalog.category c on c.category_id = p.category_id
                where a.status = 'ACTIVE'
                order by a.end_time, a.auction_id
                """, (row, index) -> {
                    Map<String, Object> session = new LinkedHashMap<>();
                    session.put("auction_id", row.getString("auction_id"));
                    session.put("title", row.getString("product_name"));
                    session.put("category", row.getString("category_name"));
                    session.put("image_url", java.util.Objects.requireNonNullElse(row.getString("image_url"), ""));
                    session.put("ends_at", row.getObject("end_time", OffsetDateTime.class));
                    session.put("bid_increment", BidIncrements.of(row.getBigDecimal("start_price"),
                            row.getBigDecimal("bid_increment_percent"), row.getBigDecimal("current_price")));
                    session.put("opening_price", row.getBigDecimal("start_price"));
                    session.put("bid_count", row.getLong("bid_count"));
                    session.put("current_price", row.getBigDecimal("current_price"));
                    session.put("flag", null);
                    session.put("priority", null);
                    return session;
                });
        Map<String, Object> kpis = new LinkedHashMap<>();
        kpis.put("live_sessions", sessions.size());
        kpis.put("live_bids", sessions.stream().mapToLong(s -> (Long) s.get("bid_count")).sum());
        kpis.put("live_opening_value", sessions.stream().map(s -> (BigDecimal) s.get("opening_price"))
                .reduce(BigDecimal.ZERO, BigDecimal::add));
        kpis.put("upcoming_24h", jdbc.queryForObject("""
                select count(*) from auction.auction
                where status = 'SCHEDULED' and start_time >= ? and start_time < ?
                """, Long.class, now, now.plusHours(24)));
        for (String field : List.of("live_activity", "pending_consignments", "vip_priority", "vip_tier",
                "upcoming_note", "hammer_rate", "hammer_rate_delta")) {
            kpis.put(field, null);
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("generated_at", now);
        result.put("kpis", kpis);
        result.put("live_total", sessions.size());
        result.put("live_sessions", sessions);
        result.put("categories", sessions.stream().map(s -> (String) s.get("category")).distinct().sorted().toList());
        result.put("appraisal_total", null);
        result.put("urgent_appraisals", null);
        // Bước giá bất thường: cảnh báo nặng nhất hiện ở dashboard, kèm tổng số và danh sách để xem thêm
        List<Map<String, Object>> alerts = anomalies.detect();
        result.put("anomaly", alerts.isEmpty() ? null : alerts.get(0));
        result.put("anomalies", alerts);
        result.put("anomaly_total", alerts.size());
        result.put("anomaly_rule", anomalies.rule());
        result.put("anti_snipe", null);
        result.put("guard_engine", null);
        result.put("unavailable_fields", List.of("kpis.live_activity", "kpis.pending_consignments",
                "kpis.vip_priority", "kpis.vip_tier", "kpis.upcoming_note", "kpis.hammer_rate",
                "kpis.hammer_rate_delta", "live_sessions.priority", "live_sessions.flag",
                "appraisal_total", "urgent_appraisals", "anti_snipe", "guard_engine"));
        return result;
    }
}
