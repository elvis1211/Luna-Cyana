package com.nexus.backend.order.service;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.order.repository.OrderRepository;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Hoàn tất đơn sau khi giao, dùng chung cho đơn Mua trên sàn và đơn đấu giá:
 * - Buyer bấm "Đã nhận được hàng": đơn DELIVERED -> COMPLETED ngay, Buyer bỏ quyền Return, payout đủ điều kiện
 *   và +2 điểm uy tín được xét ngay (chốt ngày 25/11/2026).
 * - Không bấm: hết 7 ngày kể từ lúc giao mà không có Return thì hệ thống tự hoàn tất (đặc tả v0.8 mục 10).
 *   Đơn Mua trên sàn do DirectOrderLifecycleService.complete xử lý; đơn đấu giá do completeAuction ở đây.
 */
@Service
public class OrderReceiptService {

    static final String DELIVERED = "DELIVERED";
    /** Return đang mở: chưa hoàn tất đơn được */
    private static final String OPEN_RETURN = "exists (select 1 from ops.complaint c where c.order_id = o.order_id and c.status in ('NEW', 'AWAITING_RETURN'))";

    private final JdbcTemplate jdbc;
    private final OrderLifecycleSettings cfg;

    public OrderReceiptService(JdbcTemplate jdbc, OrderLifecycleSettings cfg) {
        this.jdbc = jdbc;
        this.cfg = cfg;
    }

    /** Buyer xác nhận đã nhận hàng; chỉ đơn của chính mình, đang DELIVERED và không có Return đang mở */
    @Transactional
    public Map<String, Object> confirmReceived(long buyerId, String orderId) {
        Long id = PublicId.parse(OrderRepository.ORDER_PREFIX, orderId);
        if (id == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Order not found");
        }
        List<Map<String, Object>> rows = jdbc.queryForList(
                "select o.user_id, o.order_status, " + OPEN_RETURN + " as open_return from commerce.orders o where o.order_id = ? for update", id);
        if (rows.isEmpty() || ((Number) rows.get(0).get("user_id")).longValue() != buyerId) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Order not found");
        }
        Map<String, Object> o = rows.get(0);
        if (Boolean.TRUE.equals(o.get("open_return"))) {
            throw new ApiException(HttpStatus.CONFLICT, "This order has a return request in progress");
        }
        if (!DELIVERED.equals(o.get("order_status"))) {
            throw new ApiException(HttpStatus.CONFLICT, "Only delivered orders can be confirmed as received");
        }
        jdbc.update("""
                update commerce.orders set order_status = 'COMPLETED', completed_at = now(), receipt_confirmed_at = now()
                where order_id = ?""", id);
        history(id, "BUYER", buyerId, "Buyer confirmed receipt; return window closed");
        // Payout đã tạo (chờ 7 ngày) thì đủ điều kiện ngay; COD vẫn phải đối soát xong (StaffWorkGenerator.payouts)
        jdbc.update("update commerce.payout set eligible_at = now() where order_id = ? and status = 'NOT_ELIGIBLE' and eligible_at > now()", id);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("order_id", PublicId.format(OrderRepository.ORDER_PREFIX, id));
        out.put("order_status", "COMPLETED");
        out.put("receipt_confirmed_at", jdbc.queryForObject("select receipt_confirmed_at from commerce.orders where order_id = ?", OffsetDateTime.class, id));
        return out;
    }

    /** Đơn đấu giá đã giao đủ 7 ngày (cấu hình app.order.direct-sale.complete-after), không có Return đang mở */
    public List<Long> dueAuctionCompletion() {
        return jdbc.queryForList("select o.order_id from commerce.orders o"
                + " where o.source_type <> 'DIRECT_SALE' and o.order_status = 'DELIVERED'"
                + " and (select max(s.delivered_at) from logistics.shipment s where s.order_id = o.order_id) <= now() - ? * interval '1 second'"
                + " and not " + OPEN_RETURN
                + " order by o.order_id limit 200", Long.class, cfg.completeAfter.toSeconds());
    }

    @Transactional
    public boolean completeAuction(long orderId) {
        int updated = jdbc.update("update commerce.orders o set order_status = 'COMPLETED', completed_at = now()"
                + " where o.order_id = ? and o.source_type <> 'DIRECT_SALE' and o.order_status = 'DELIVERED' and not " + OPEN_RETURN, orderId);
        if (updated > 0) {
            history(orderId, "SYSTEM", null, "Return window closed");
        }
        return updated > 0;
    }

    private void history(long orderId, String actorType, Long actorId, String reason) {
        jdbc.update("insert into commerce.order_status_history(order_id,status,actor_type,actor_id,reason) values (?,'COMPLETED',?,?,?)",
                orderId, actorType, actorId, reason);
    }
}
