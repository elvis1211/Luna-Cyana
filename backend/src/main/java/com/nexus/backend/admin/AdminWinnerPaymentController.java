package com.nexus.backend.admin;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffops.common.Ops;
import com.nexus.backend.staffops.common.OpsJdbc;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Trang Admin "Thanh toán của người thắng" (v0.8 mục 6.6, 6.7): theo dõi hạn 24 giờ, chỉ xem. Trạng thái:
 * AWAITING_PAYMENT (chưa trả, còn trong hạn hoặc chờ job xử lý), PAID (đã tất toán), TRANSACTION_NOT_COMPLETED (Winner bùng,
 * tịch thu cọc), FLAGGED (Finance đang xác minh lỗi cổng thanh toán).
 */
@RestController
@RequestMapping("/api/v1/admin/winner-payments")
@Tag(name = "Admin Winner Payments", description = "Theo dõi Winner thanh toán trong hạn")
public class AdminWinnerPaymentController {

    private static final List<String> STATUSES = List.of("AWAITING_PAYMENT", "PAID", "TRANSACTION_NOT_COMPLETED", "FLAGGED");

    private final JdbcTemplate jdbc;
    private final long paymentWindowHours;

    public AdminWinnerPaymentController(OpsJdbc opsJdbc, @Value("${app.cart.payment-window-hours:24}") long paymentWindowHours) {
        this.jdbc = opsJdbc.template();
        this.paymentWindowHours = paymentWindowHours;
    }

    private static final String ROWS = """
            select * from (
              select a.auction_id, p.product_name, a.hammer_price, coalesce(a.closed_at, a.end_time) as closed_at, a.winner_id,
                     a.awaiting_seller_data, a.payment_clock_at,
                     coalesce(pr.full_name, u.user_name) as winner_name, u.is_locked,
                     (select d.required_amount from auction.auction_deposit d where d.auction_id = a.auction_id and d.user_id = a.winner_id) as deposit,
                     s.settled_at as paid_at, i.status as incident_status, i.created_at as incident_at, i.decision_note as incident_note,
                     coalesce(dp.full_name, du.user_name) as incident_by,
                     (select im.image_url from catalog.product_image im where im.product_id = p.product_id
                      order by im.is_primary desc, im.display_order, im.image_id limit 1) as image_url,
                     case when s.auction_id is not null then 'PAID'
                          when a.settlement_status = 'NOT_COMPLETED' then 'TRANSACTION_NOT_COMPLETED'
                          when i.status in ('PENDING', 'GATEWAY_ERROR') then 'FLAGGED'
                          else 'AWAITING_PAYMENT' end as status
              from auction.auction a
              join catalog.product p on p.product_id = a.product_id
              join identity.users u on u.user_id = a.winner_id left join identity.profile pr on pr.user_id = a.winner_id
              left join commerce.auction_settlement s on s.auction_id = a.auction_id
              left join commerce.payment_incident i on i.auction_id = a.auction_id
              left join identity.users du on du.user_id = i.decided_by left join identity.profile dp on dp.user_id = i.decided_by
              where a.status = 'ENDED' and a.winner_id is not null
                -- VOIDED (V66): kết quả lô đã huỷ và hoàn cọc, không còn là khoản chờ thanh toán của người thắng
                and a.settlement_status is distinct from 'VOIDED'
            ) x""";

    @Operation(summary = "Danh sách Winner theo trạng thái thanh toán; keyword theo tên sản phẩm / mã phiên")
    @GetMapping
    public Map<String, Object> list(@RequestParam(required = false) String status, @RequestParam(required = false) String keyword,
                                    @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        String st = Ops.oneOf(Ops.upper(status), "status", STATUSES);
        String kw = Ops.blankToNull(keyword);
        List<Map<String, Object>> all = new ArrayList<>();
        for (Map<String, Object> r : jdbc.queryForList(ROWS + " order by closed_at desc, auction_id desc")) {
            Map<String, Object> row = row(r);
            if (Ops.matches(kw, (String) row.get("product_name"), (String) row.get("auction_id"))) {
                all.add(row);
            }
        }
        Map<String, Object> counts = new LinkedHashMap<>();
        counts.put("all", all.size());
        STATUSES.forEach(s -> counts.put(s, all.stream().filter(r -> s.equals(r.get("status"))).count()));
        OffsetDateTime today = Ops.startOfTodayVn();
        BigDecimal awaitingAmount = all.stream().filter(r -> "AWAITING_PAYMENT".equals(r.get("status")))
                .map(r -> (BigDecimal) r.get("remaining_amount")).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal forfeited = all.stream().filter(r -> "TRANSACTION_NOT_COMPLETED".equals(r.get("status")))
                .map(r -> (BigDecimal) r.get("deposit")).reduce(BigDecimal.ZERO, BigDecimal::add);
        Map<String, Object> summary = map(
                "awaiting", counts.get("AWAITING_PAYMENT"),
                "awaiting_amount", awaitingAmount,
                "paid_today", all.stream().filter(r -> r.get("paid_at") != null && !((OffsetDateTime) r.get("paid_at")).isBefore(today)).count(),
                "not_completed", counts.get("TRANSACTION_NOT_COMPLETED"),
                "forfeited_amount", forfeited,
                "flagged", counts.get("FLAGGED"));
        List<Map<String, Object>> rows = all.stream().filter(r -> st == null || st.equals(r.get("status"))).toList();
        int p = Ops.page(page);
        int z = Ops.size(size);
        return map("data", Ops.slice(rows, p, z), "pagination", Ops.pagination(p, z, rows.size()), "summary", summary, "counts", counts);
    }

    @GetMapping("/{auctionId}")
    public Map<String, Object> detail(@PathVariable String auctionId) {
        long id = Ops.parse(PublicId.AUCTION, auctionId);
        List<Map<String, Object>> found = jdbc.queryForList(ROWS + " where auction_id = ?", id);
        if (found.isEmpty()) {
            throw Ops.notFound();
        }
        Map<String, Object> r = found.get(0);
        Map<String, Object> d = row(r);
        d.put("flag", r.get("incident_status") == null ? null : map("raised_by", r.get("incident_by") == null ? "Hệ thống" : r.get("incident_by"),
                "raised_at", r.get("incident_at"), "note", r.get("incident_note") == null ? "Nghi lỗi cổng thanh toán VNPAY" : r.get("incident_note")));
        List<Map<String, Object>> timeline = new ArrayList<>();
        timeline.add(map("at", r.get("closed_at"), "label", "Phiên kết thúc", "description", "Giá chốt " + plain((BigDecimal) r.get("hammer_price")), "tone", "info"));
        if (r.get("deposit") != null) {
            timeline.add(map("at", r.get("closed_at"), "label", "Giữ cọc của người thắng", "description", plain((BigDecimal) r.get("deposit")), "tone", "info"));
        }
        if (r.get("incident_at") != null) {
            timeline.add(map("at", r.get("incident_at"), "label", "Sự cố cổng thanh toán", "description", "Trạng thái xác minh: " + r.get("incident_status"),
                    "tone", "warn"));
        }
        switch ((String) d.get("status")) {
            case "PAID" -> timeline.add(map("at", r.get("paid_at"), "label", "Đã thanh toán", "description", "Đơn đã tất toán", "tone", "ok"));
            case "TRANSACTION_NOT_COMPLETED" -> timeline.add(map("at", d.get("payment_due_at"), "label", "Quá hạn thanh toán",
                    "description", "Tịch thu cọc, chia 70% Seller / 30% nền tảng; trừ điểm uy tín", "tone", "bad"));
            default -> timeline.add(map("at", d.get("payment_due_at"), "label", "Hạn thanh toán", "description", "Chờ người thắng thanh toán", "tone", "warn"));
        }
        d.put("timeline", timeline);
        return d;
    }

    private Map<String, Object> row(Map<String, Object> r) {
        BigDecimal hammer = r.get("hammer_price") == null ? BigDecimal.ZERO : (BigDecimal) r.get("hammer_price");
        BigDecimal deposit = r.get("deposit") == null ? BigDecimal.ZERO : (BigDecimal) r.get("deposit");
        OffsetDateTime closed = (OffsetDateTime) r.get("closed_at");
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("auction_id", PublicId.format(PublicId.AUCTION, ((Number) r.get("auction_id")).longValue()));
        m.put("product_name", r.get("product_name"));
        m.put("image_url", r.get("image_url"));
        m.put("winner_display", mask((String) r.get("winner_name")));
        m.put("winner_tier", null);
        m.put("winner_penalized", Boolean.TRUE.equals(r.get("is_locked")) || "TRANSACTION_NOT_COMPLETED".equals(r.get("status")));
        m.put("hammer_price", hammer);
        m.put("deposit", deposit);
        m.put("remaining_amount", hammer.subtract(deposit).max(BigDecimal.ZERO));
        m.put("closed_at", closed);
        // Chờ người bán bổ sung dữ liệu: chưa có hạn; đã bổ sung: tính từ lúc dữ liệu đủ (V64)
        OffsetDateTime clock = Boolean.TRUE.equals(r.get("awaiting_seller_data")) ? null
                : r.get("payment_clock_at") != null ? (OffsetDateTime) r.get("payment_clock_at") : closed;
        m.put("payment_due_at", clock == null ? null : clock.plusHours(paymentWindowHours));
        m.put("awaiting_seller_data", Boolean.TRUE.equals(r.get("awaiting_seller_data")));
        m.put("paid_at", r.get("paid_at"));
        m.put("status", r.get("status"));
        return m;
    }

    /** "Nguyễn Hoàng Nam" → "Nguyễn H. Nam"; một từ thì giữ chữ đầu */
    static String mask(String name) {
        if (name == null || name.isBlank()) {
            return "Ẩn danh";
        }
        String[] parts = name.trim().split("\\s+");
        if (parts.length == 1) {
            return parts[0].charAt(0) + "***";
        }
        StringBuilder sb = new StringBuilder(parts[0]);
        for (int i = 1; i < parts.length - 1; i++) {
            sb.append(' ').append(parts[i].charAt(0)).append('.');
        }
        return sb.append(' ').append(parts[parts.length - 1]).toString();
    }

    private static String plain(BigDecimal v) {
        return v == null ? "0đ" : String.format("%,d", v.longValue()).replace(',', '.') + "đ";
    }
}
