package com.nexus.backend.order.repository;

import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.order.dto.response.OrderItemResponse;
import com.nexus.backend.order.dto.response.OrderResponse;
import com.nexus.backend.order.dto.response.OrderShipmentResponse;
import com.nexus.backend.order.dto.response.OrderStatusEntryResponse;
import com.nexus.backend.order.dto.response.ShippingAddressResponse;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Truy vấn đọc đơn hàng (JDBC, cùng kiểu CheckoutRepository). Quyền xem nằm ngay trong SQL:
 * Buyer lọc theo orders.user_id, Seller lọc theo orders.seller_id, nên đơn của người khác không bao giờ được đọc lên.
 */
@Repository
public class OrderRepository {

    public static final String ORDER_PREFIX = "ORD";

    /** Bộ lọc danh sách. Đúng một trong buyerId / sellerId được đặt. Các giá trị lọc đã được service kiểm tra. */
    public record Filter(Long buyerId, Long sellerId, String status, String paymentStatus, String keyword) {
    }

    private static final String SELECT = """
            select o.order_id,o.source_type,o.order_status,o.payment_status,o.payment_method_code,o.order_time,o.user_id,o.seller_id,
                   o.subtotal_amount,o.discount_amount,o.shipping_fee,o.tax,o.platform_fee,o.deposit_applied,o.total_amount,
                   o.voucher_code,o.payment_deadline
            from commerce.orders o
            """;

    private final JdbcTemplate jdbc;

    public OrderRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public long count(Filter filter) {
        List<Object> args = new ArrayList<>();
        String where = where(filter, args);
        Long total = jdbc.queryForObject("select count(*) from commerce.orders o" + where, Long.class, args.toArray());
        return total == null ? 0 : total;
    }

    /** Một trang đơn, mới nhất trước; chưa có items (xem {@link #items}). */
    public List<OrderResponse> page(Filter filter, int page, int size) {
        List<Object> args = new ArrayList<>();
        String where = where(filter, args);
        args.add(size);
        args.add((long) (page - 1) * size);
        return jdbc.query(SELECT + where + " order by o.order_time desc, o.order_id desc limit ? offset ?",
                (rs, n) -> map(rs), args.toArray());
    }

    /** Đơn theo id, chỉ khi thuộc Buyer (buyerId) hoặc Seller (sellerId) đang hỏi; ngược lại rỗng (controller trả 404). */
    public Optional<OrderResponse> find(long orderId, Long buyerId, Long sellerId) {
        List<Object> args = new ArrayList<>();
        args.add(orderId);
        StringBuilder where = new StringBuilder(" where o.order_id = ?");
        if (buyerId != null) {
            where.append(" and o.user_id = ?");
            args.add(buyerId);
        }
        if (sellerId != null) {
            where.append(" and o.seller_id = ?");
            args.add(sellerId);
        }
        return jdbc.query(SELECT + where, (rs, n) -> map(rs), args.toArray()).stream().findFirst();
    }

    /** Các dòng hàng của nhiều đơn, gom theo order_id (một truy vấn cho cả trang, tránh N+1). */
    public Map<Long, List<OrderItemResponse>> items(Collection<Long> orderIds) {
        Map<Long, List<OrderItemResponse>> result = new HashMap<>();
        if (orderIds.isEmpty()) {
            return result;
        }
        String marks = String.join(",", java.util.Collections.nCopies(orderIds.size(), "?"));
        jdbc.query("""
                select op.order_id,op.product_id,p.product_name,op.quantity,op.unit_price,s.auction_id,
                       coalesce(a.closed_by_buy_now,false) as buy_now
                from trading.order_product op
                join catalog.product p on p.product_id = op.product_id
                left join commerce.auction_settlement s on s.order_id = op.order_id and s.product_id = op.product_id
                left join auction.auction a on a.auction_id = s.auction_id
                where op.order_id in (""" + marks + ") order by op.order_product_id", rs -> {
            long auction = rs.getLong("auction_id");
            boolean hasAuction = !rs.wasNull();
            BigDecimal price = rs.getBigDecimal("unit_price");
            int quantity = rs.getInt("quantity");
            String source = !hasAuction ? "DIRECT_SALE" : rs.getBoolean("buy_now") ? "BUY_NOW" : "AUCTION";
            result.computeIfAbsent(rs.getLong("order_id"), k -> new ArrayList<>()).add(new OrderItemResponse(
                    PublicId.format(PublicId.PRODUCT, rs.getLong("product_id")), rs.getString("product_name"), quantity, price,
                    price.multiply(BigDecimal.valueOf(quantity)),
                    hasAuction ? PublicId.format(PublicId.AUCTION, auction) : null, source));
        }, orderIds.toArray());
        return result;
    }

    /** Địa chỉ giao hàng đã chốt cho đơn (bản chụp CHECKOUT_SNAPSHOT, không phải sổ địa chỉ hiện tại của Buyer). */
    public Optional<ShippingAddressResponse> address(long orderId) {
        return jdbc.query("""
                select ua.receiver_name,ua.receiver_phone,ua.street_detail,ua.ward,ua.district,ua.province
                from commerce.orders o join identity.user_address ua on ua.address_id = o.address_id
                where o.order_id = ?
                """, (rs, n) -> new ShippingAddressResponse(rs.getString(1), rs.getString(2), rs.getString(3),
                rs.getString(4), rs.getString(5), rs.getString(6)), orderId).stream().findFirst();
    }

    public List<OrderShipmentResponse> shipments(long orderId) {
        return jdbc.query("select status,tracking_number from logistics.ghn_dispatch where order_id = ? order by client_order_code",
                (rs, n) -> new OrderShipmentResponse(rs.getString(1), rs.getString(2)), orderId);
    }

    public List<OrderStatusEntryResponse> history(long orderId) {
        return jdbc.query("select status,changed_at from commerce.order_status_history where order_id = ? order by changed_at, history_id",
                (rs, n) -> new OrderStatusEntryResponse(rs.getString(1), rs.getObject(2, OffsetDateTime.class)), orderId);
    }

    private static String where(Filter f, List<Object> args) {
        StringBuilder sql = new StringBuilder(" where 1=1");
        if (f.buyerId() != null) {
            sql.append(" and o.user_id = ?");
            args.add(f.buyerId());
        }
        if (f.sellerId() != null) {
            sql.append(" and o.seller_id = ?");
            args.add(f.sellerId());
        }
        if (f.status() != null) {
            sql.append(" and o.order_status = ?");
            args.add(f.status());
        }
        if (f.paymentStatus() != null) {
            sql.append(" and o.payment_status = ?");
            args.add(f.paymentStatus());
        }
        if (f.keyword() != null) {
            sql.append(" and exists (select 1 from trading.order_product op join catalog.product p on p.product_id = op.product_id"
                    + " where op.order_id = o.order_id and lower(p.product_name) like ? escape '\\')");
            args.add("%" + escapeLike(f.keyword().toLowerCase(java.util.Locale.ROOT)) + "%");
        }
        return sql.toString();
    }

    private static String escapeLike(String s) {
        return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    private static OrderResponse map(ResultSet rs) throws SQLException {
        long seller = rs.getLong("seller_id");
        boolean hasSeller = !rs.wasNull();
        return new OrderResponse(PublicId.format(ORDER_PREFIX, rs.getLong("order_id")), rs.getString("source_type"),
                rs.getString("order_status"), rs.getString("payment_status"), rs.getString("payment_method_code"),
                rs.getObject("order_time", OffsetDateTime.class), PublicId.format(PublicId.USER, rs.getLong("user_id")),
                hasSeller ? PublicId.format(PublicId.USER, seller) : null,
                rs.getBigDecimal("subtotal_amount"), rs.getBigDecimal("discount_amount"), rs.getBigDecimal("shipping_fee"),
                rs.getBigDecimal("tax"), rs.getBigDecimal("platform_fee"), rs.getBigDecimal("deposit_applied"),
                rs.getBigDecimal("total_amount"), List.of(), rs.getString("voucher_code"),
                rs.getObject("payment_deadline", OffsetDateTime.class), null, null, null);
    }
}
