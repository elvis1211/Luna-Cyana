package com.nexus.backend.staffops.session;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.common.util.BidIncrements;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffops.common.Ops;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Giám sát phiên chỉ đọc (SCRUM-554 AC-03, BR-STA-05). Không có tạm dừng / rút bid / đình chỉ bidder.
 * Hủy phiên là thao tác riêng theo ngưỡng Reserve (mục 6.8 v0.8), xem AuctionCancelService.
 * Người đặt giá chỉ hiện bí danh theo thứ tự tham gia, không lộ danh tính.
 */
@Service
public class StaffMonitorService {

    private final JdbcTemplate jdbc;

    public StaffMonitorService(com.nexus.backend.staffops.common.OpsJdbc opsJdbc) {
        this.jdbc = opsJdbc.template();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> monitor(String auctionId) {
        long id = Ops.parse(PublicId.AUCTION, auctionId);
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select a.*, p.product_name, p.product_branch, p.description, s.name as session_name,
                       (select i.image_url from catalog.product_image i where i.product_id = p.product_id
                        order by i.is_primary desc, i.display_order, i.image_id limit 1) as image_url
                from auction.auction a join catalog.product p on p.product_id = a.product_id
                left join ops.auction_session s on s.session_id = a.session_id
                where a.auction_id = ?""", id);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        Map<String, Object> a = rows.get(0);
        List<Map<String, Object>> bidRows = jdbc.queryForList("""
                select bid_id, user_id, bid_amount, bid_time, status, is_auto_bid from trading.bid
                where auction_id = ? order by bid_time desc, bid_id desc limit 50""", id);
        // Bí danh theo thứ tự lượt đặt giá đầu tiên của từng người
        Map<Long, String> alias = new LinkedHashMap<>();
        jdbc.query("""
                select user_id from trading.bid where auction_id = ? group by user_id order by min(bid_time), user_id""",
                rs -> {
                    alias.put(rs.getLong(1), "Bidder-" + (alias.size() + 1));
                }, id);
        BigDecimal top = bidRows.stream().filter(b -> "VALID".equals(b.get("status")))
                .map(b -> (BigDecimal) b.get("bid_amount")).max(BigDecimal::compareTo).orElse(null);
        Long leader = bidRows.stream().filter(b -> "VALID".equals(b.get("status")) && top != null && top.compareTo((BigDecimal) b.get("bid_amount")) == 0)
                .map(b -> ((Number) b.get("user_id")).longValue()).findFirst().orElse(null);
        List<Map<String, Object>> bids = new ArrayList<>();
        boolean leaderMarked = false;
        for (Map<String, Object> b : bidRows) {
            long user = ((Number) b.get("user_id")).longValue();
            String status;
            if (!"VALID".equals(b.get("status"))) {
                status = "RETRACTED";
            } else if (!leaderMarked && leader != null && leader == user && top.compareTo((BigDecimal) b.get("bid_amount")) == 0) {
                status = "LEADING";
                leaderMarked = true;
            } else {
                status = "OUTBID";
            }
            bids.add(map("bid_id", PublicId.format(PublicId.BID, ((Number) b.get("bid_id")).longValue()),
                    "at", b.get("bid_time"), "bidder_alias", alias.get(user),
                    "channel", Boolean.TRUE.equals(b.get("is_auto_bid")) ? "Đặt tự động" : "Web",
                    "amount", b.get("bid_amount"), "status", status));
        }
        List<Map<String, Object>> bidders = alias.values().stream()
                .map(name -> map("alias", name, "vip", false, "suspended", false)).toList();
        BigDecimal start = (BigDecimal) a.get("start_price");
        BigDecimal current = top == null ? start : top;
        BigDecimal leaderDeposit = leader == null ? null : jdbc.query("""
                select required_amount from auction.auction_deposit where auction_id = ? and user_id = ?""",
                (rs, i) -> rs.getBigDecimal(1), id, leader).stream().findFirst().orElse(null);
        String status = switch ((String) a.get("status")) {
            case "ENDED" -> "ENDED";
            case "UNSOLD" -> "UNSOLD";
            case "SCHEDULED", "DRAFT", "PENDING" -> "SCHEDULED";
            case "CANCELLED" -> "CANCELLED";
            default -> "LIVE";
        };
        List<Map<String, Object>> upcoming = new ArrayList<>();
        Object session = a.get("session_id");
        if (session != null) {
            List<Map<String, Object>> lots = jdbc.queryForList("""
                    select a.auction_id, a.status, a.start_price, p.product_name,
                           (select i.image_url from catalog.product_image i where i.product_id = p.product_id
                            order by i.is_primary desc, i.display_order, i.image_id limit 1) as image_url
                    from auction.auction a join catalog.product p on p.product_id = a.product_id
                    where a.session_id = ? order by a.auction_id""", session);
            for (int i = 0; i < lots.size(); i++) {
                Map<String, Object> l = lots.get(i);
                if ("SCHEDULED".equals(l.get("status")) && ((Number) l.get("auction_id")).longValue() != id) {
                    upcoming.add(map("lot_no", i + 1, "title", l.get("product_name"),
                            "image_url", l.get("image_url") == null ? "" : l.get("image_url"), "opening_bid", l.get("start_price")));
                }
            }
        }
        long verified = jdbc.queryForObject("select count(*) from auction.auction_deposit where auction_id = ? and status in ('LOCKED', 'HELD')",
                Long.class, id);
        Map<String, Object> lot = map(
                "lot_no", 1,
                "title", a.get("product_name"),
                "brand_line", a.get("product_branch") == null ? "" : a.get("product_branch"),
                "description", a.get("description") == null ? "" : a.get("description"),
                "image_url", a.get("image_url") == null ? "" : a.get("image_url"),
                "opening_bid", start,
                "current_price", current,
                "bid_increment", BidIncrements.of(start, (BigDecimal) a.get("bid_increment_percent"), current),
                "ends_at", a.get("end_time"),
                "leader_deposit", leaderDeposit,
                "leader_display_name", leader == null ? null : alias.get(leader));
        return map(
                "auction_id", PublicId.format(PublicId.AUCTION, id),
                "session_name", a.get("session_name") != null ? a.get("session_name") : a.get("product_name"),
                "venue", "Trực tuyến",
                "status", status,
                "status_reason", a.get("cancel_reason"),
                "verified_bidders", verified,
                "engine_latency_ms", null,
                "ledger_signed", false,
                "lot", lot,
                "bids", bids,
                "bidders", bidders,
                "upcoming", upcoming,
                "server_time", OffsetDateTime.now(),
                "read_only", true);
    }
}
