package com.nexus.backend.auction.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Phát hiện bước giá bất thường trong các phiên đang chạy, để bộ phận đấu giá theo dõi hoặc huỷ phiên.
 * Chỉ cảnh báo, không chặn hay rút bid (giám sát chỉ đọc, đặc tả v0.8 mục 6.8).
 *
 * Một lượt bid hợp lệ bị gắn cờ khi giá tăng từ {@link #SPIKE_RATIO} trở lên so với giá liền trước trong phiên
 * (lượt bid hợp lệ trước đó, hoặc giá khởi điểm nếu là lượt đầu), và được đặt trong {@link #LOOKBACK}.
 * Kèm thông tin tài khoản trả giá: mới tạo (dưới {@link #NEW_ACCOUNT_HOURS} giờ) là dấu hiệu đặt giá ảo hay gặp.
 * Bí danh người trả giá đánh số giống trang giám sát phiên (Bidder-1, Bidder-2… theo thứ tự đặt giá lần đầu).
 */
@Service
public class BidAnomalyDetector {

    /** Mức tăng so với giá liền trước để gắn cờ (0.50 = +50%) */
    public static final BigDecimal SPIKE_RATIO = new BigDecimal("0.50");

    /** Chỉ xét các lượt bid trong khoảng thời gian gần đây */
    public static final Duration LOOKBACK = Duration.ofHours(24);

    /** Tài khoản tạo chưa quá số giờ này được ghi chú là tài khoản mới */
    public static final long NEW_ACCOUNT_HOURS = 72;

    /** Số cảnh báo tối đa trả về, nặng nhất trước */
    public static final int MAX_ALERTS = 5;

    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final JdbcTemplate jdbc;

    public BidAnomalyDetector(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Các lượt bid bất thường của phiên đang chạy, mức tăng lớn nhất trước */
    public List<Map<String, Object>> detect() {
        OffsetDateTime now = OffsetDateTime.now(VN);
        return jdbc.query("""
                with ordered as (
                    select b.bid_id, b.auction_id, b.user_id, b.bid_amount, b.bid_time,
                           coalesce(lag(b.bid_amount) over (partition by b.auction_id order by b.bid_time, b.bid_id), a.start_price) as prev_amount
                    from trading.bid b join auction.auction a on a.auction_id = b.auction_id
                    where a.status = 'ACTIVE' and b.status = 'VALID'
                ),
                bidders as (
                    select auction_id, user_id,
                           row_number() over (partition by auction_id order by min(bid_time), user_id) as bidder_no
                    from trading.bid group by auction_id, user_id
                )
                select o.auction_id, o.bid_amount, o.prev_amount, o.bid_time, p.product_name, u.created_at as account_created,
                       bd.bidder_no,
                       (select count(*) from trading.bid x where x.auction_id = o.auction_id and x.user_id = o.user_id
                          and x.status = 'VALID') as bidder_bids
                from ordered o
                join auction.auction a on a.auction_id = o.auction_id
                join catalog.product p on p.product_id = a.product_id
                join identity.users u on u.user_id = o.user_id
                join bidders bd on bd.auction_id = o.auction_id and bd.user_id = o.user_id
                where o.bid_time >= ? and o.prev_amount > 0 and o.bid_amount >= o.prev_amount * (1 + ?)
                order by (o.bid_amount - o.prev_amount) / o.prev_amount desc, o.bid_time desc
                limit ?""", (rs, i) -> {
            BigDecimal from = rs.getBigDecimal("prev_amount");
            BigDecimal to = rs.getBigDecimal("bid_amount");
            OffsetDateTime created = rs.getObject("account_created", OffsetDateTime.class);
            Map<String, Object> alert = new LinkedHashMap<>();
            alert.put("auction_id", rs.getString("auction_id"));
            alert.put("title", rs.getString("product_name"));
            alert.put("spike_ratio", to.subtract(from).divide(from, 4, RoundingMode.HALF_UP));
            alert.put("price_from", from);
            alert.put("price_to", to);
            alert.put("bid_at", rs.getObject("bid_time", OffsetDateTime.class));
            alert.put("bidder_alias", "Bidder-" + rs.getLong("bidder_no"));
            alert.put("bidder_note", note(created, now, rs.getLong("bidder_bids")));
            alert.put("new_account", created != null && Duration.between(created, now).toHours() < NEW_ACCOUNT_HOURS);
            alert.put("status", "OPEN");
            return alert;
        }, now.minus(LOOKBACK), SPIKE_RATIO, MAX_ALERTS);
    }

    /** Ghi chú về tài khoản trả giá: tuổi tài khoản và số lượt bid trong phiên */
    static String note(OffsetDateTime created, OffsetDateTime now, long bids) {
        String age;
        if (created == null) {
            age = "Chưa rõ ngày tạo tài khoản";
        } else {
            long hours = Math.max(0, Duration.between(created, now).toHours());
            age = hours < NEW_ACCOUNT_HOURS
                    ? "Tài khoản mới tạo " + (hours < 1 ? "chưa tới 1 giờ" : hours + " giờ") + " trước, dễ là đặt giá ảo"
                    : "Tài khoản tạo ngày " + created.atZoneSameInstant(VN).format(DATE);
        }
        return age + " · " + bids + " lượt bid trong phiên";
    }

    /** Ngưỡng đang áp dụng, để giao diện ghi rõ cho staff */
    public Map<String, Object> rule() {
        Map<String, Object> rule = new LinkedHashMap<>();
        rule.put("spike_ratio", SPIKE_RATIO);
        rule.put("lookback_hours", LOOKBACK.toHours());
        rule.put("new_account_hours", NEW_ACCOUNT_HOURS);
        return rule;
    }
}
