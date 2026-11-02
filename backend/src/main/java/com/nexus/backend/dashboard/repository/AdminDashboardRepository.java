package com.nexus.backend.dashboard.repository;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Truy vấn tổng hợp, chỉ đọc, cho Admin Dashboard. Mọi khoảng thời gian là [from, to).
 * "Đơn đã trả tiền" tính theo payment SUCCESS, không theo order_status, để số liệu không đổi khi đơn đi tiếp sang
 * các trạng thái sau PAID (FR-ORD-01).
 */
@Repository
public class AdminDashboardRepository {

    public record DayTotal(LocalDate day, BigDecimal gmv, BigDecimal shippingRevenue) {
    }

    public record PaymentStat(String method, long finished, long succeeded, BigDecimal volume) {
    }

    public record ClosedStats(long closed, long sold, long bids) {
    }

    public record ShipmentRow(long id, String trackingNumber, String lot, String carrier, String status,
                              String destination, LocalDate estimatedDelivery) {
    }

    private final JdbcTemplate jdbc;

    public AdminDashboardRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Doanh số theo ngày (giờ Việt Nam); ngày không có đơn thì không có dòng. */
    public List<DayTotal> dailyTotals(OffsetDateTime from, OffsetDateTime to) {
        return jdbc.query("""
                select (p.paid_at at time zone 'Asia/Ho_Chi_Minh')::date as day,
                       sum(o.subtotal_amount) as gmv,
                       sum(o.shipping_fee) as shipping
                from commerce.payment p
                join commerce.orders o on o.order_id = p.order_id
                where p.status = 'SUCCESS' and p.paid_at >= ? and p.paid_at < ?
                group by 1
                """,
                (row, index) -> new DayTotal(row.getObject("day", LocalDate.class), row.getBigDecimal("gmv"), row.getBigDecimal("shipping")),
                from, to);
    }

    /** Giao dịch đang chờ (PENDING) chưa có kết quả nên không tính vào tỉ lệ thành công. */
    public List<PaymentStat> paymentStats(OffsetDateTime from, OffsetDateTime to) {
        return jdbc.query("""
                select m.method_name,
                       count(p.payment_id) filter (where p.status in ('SUCCESS', 'FAILED')) as finished,
                       count(p.payment_id) filter (where p.status = 'SUCCESS') as succeeded,
                       coalesce(sum(p.amount) filter (where p.status = 'SUCCESS'), 0) as volume
                from commerce.payment_method m
                left join commerce.payment p on p.method_id = m.method_id
                     and coalesce(p.paid_at, p.created_at) >= ? and coalesce(p.paid_at, p.created_at) < ?
                where m.status = 'ACTIVE'
                group by m.method_id, m.method_name
                order by volume desc, m.method_name
                """,
                (row, index) -> new PaymentStat(row.getString("method_name"), row.getLong("finished"), row.getLong("succeeded"), row.getBigDecimal("volume")),
                from, to);
    }

    public long liveAuctions() {
        return jdbc.queryForObject("select count(*) from auction.auction where status = 'ACTIVE'", Long.class);
    }

    /** Phiên chốt trong kỳ; "sold" là phiên đã có đơn thanh toán thành công, chưa thanh toán thì chưa tính. */
    public ClosedStats closedStats(OffsetDateTime from, OffsetDateTime to) {
        return jdbc.queryForObject("""
                select count(*) as closed,
                       count(*) filter (where exists (
                           select 1 from commerce.auction_settlement s
                           join commerce.payment p on p.order_id = s.order_id
                           where s.auction_id = a.auction_id and p.status = 'SUCCESS'
                       )) as sold,
                       coalesce(sum((select count(*) from trading.bid b
                                     where b.auction_id = a.auction_id and b.status = 'VALID')), 0) as bids
                from auction.auction a
                where a.status = 'ENDED' and a.closed_at >= ? and a.closed_at < ?
                """,
                (row, index) -> new ClosedStats(row.getLong("closed"), row.getLong("sold"), row.getLong("bids")),
                from, to);
    }

    public long activeBidders(OffsetDateTime from, OffsetDateTime to) {
        return jdbc.queryForObject("""
                select count(distinct user_id) from trading.bid
                where status = 'VALID' and bid_time >= ? and bid_time < ?
                """, Long.class, from, to);
    }

    /** identity.users chưa có created_at, nên "mới" là người có bid hợp lệ đầu tiên trong kỳ. */
    public long newBidders(OffsetDateTime from, OffsetDateTime to) {
        return jdbc.queryForObject("""
                select count(*) from (
                    select min(bid_time) as first_at from trading.bid where status = 'VALID' group by user_id
                ) first_bid
                where first_at >= ? and first_at < ?
                """, Long.class, from, to);
    }

    /** Tương tự newBidders: người có phiên đầu tiên được tạo trong kỳ. Chủ sản phẩm lấy theo catalog.inventory. */
    public long newSellers(OffsetDateTime from, OffsetDateTime to) {
        return jdbc.queryForObject("""
                select count(*) from (
                    select min(a.created_at) as first_at
                    from auction.auction a
                    join catalog.inventory i on i.product_id = a.product_id
                    group by i.user_id
                ) first_listing
                where first_at >= ? and first_at < ?
                """, Long.class, from, to);
    }

    /** Số vận đơn theo trạng thái gốc trong DB, chỉ của đơn đã trả tiền. */
    public Map<String, Long> shipmentCounts(OffsetDateTime from, OffsetDateTime to) {
        Map<String, Long> counts = new LinkedHashMap<>();
        jdbc.query("""
                select s.status, count(*) as total
                from logistics.shipment s
                where s.created_at >= ? and s.created_at < ?
                  and exists (select 1 from commerce.payment p where p.order_id = s.order_id and p.status = 'SUCCESS')
                group by s.status
                """,
                row -> {
                    counts.put(row.getString("status"), row.getLong("total"));
                },
                from, to);
        return counts;
    }

    public List<ShipmentRow> recentShipments(OffsetDateTime from, OffsetDateTime to, int limit) {
        return jdbc.query("""
                select s.shipment_id, s.tracking_number, s.carrier_name, s.status, s.estimated_delivery_date, ua.province,
                       (select string_agg(pr.product_name, ', ' order by op.order_product_id)
                        from trading.order_product op
                        join catalog.product pr on pr.product_id = op.product_id
                        where op.order_id = s.order_id) as lot
                from logistics.shipment s
                join commerce.orders o on o.order_id = s.order_id
                join identity.user_address ua on ua.address_id = o.address_id
                where s.created_at >= ? and s.created_at < ?
                  and exists (select 1 from commerce.payment p where p.order_id = s.order_id and p.status = 'SUCCESS')
                order by s.created_at desc, s.shipment_id desc
                limit ?
                """,
                (row, index) -> new ShipmentRow(
                        row.getLong("shipment_id"),
                        row.getString("tracking_number"),
                        row.getString("lot"),
                        row.getString("carrier_name"),
                        row.getString("status"),
                        row.getString("province"),
                        row.getObject("estimated_delivery_date", LocalDate.class)),
                from, to, limit);
    }
}
