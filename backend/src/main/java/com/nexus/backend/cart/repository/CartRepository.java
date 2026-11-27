package com.nexus.backend.cart.repository;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class CartRepository {
    private final JdbcTemplate jdbc;
    public CartRepository(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    // Serialize cart/checkout mutations, without blocking the KEY SHARE taken by financial-ledger user FKs.
    // NO KEY UPDATE still conflicts with other mutations of this buyer; it avoids cross-purchase FK deadlocks.
    public boolean lockBuyer(long userId) {
        return !jdbc.queryForList("select user_id from identity.users where user_id = ? for no key update", Long.class, userId).isEmpty();
    }

    public boolean isBuyer(long userId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
            select exists(select 1 from identity.role_user ru join identity.role r on r.role_id=ru.role_id
                          where ru.user_id=? and upper(r.role_name)='BUYER')
            """, Boolean.class, userId));
    }

    public List<Long> expiredCartOwners(OffsetDateTime expiredBefore) {
        return jdbc.queryForList("""
            select distinct c.user_id from commerce.cart c
            join trading.cart_product cp on cp.cart_id=c.cart_id
            join auction.auction a on a.auction_id=cp.auction_id
            where a.status='ENDED' and not a.awaiting_seller_data and coalesce(a.payment_clock_at,a.end_time)<=? order by c.user_id
            """, Long.class, expiredBefore);
    }

    // Use the item's original auction, never a newer auction for the same product.
    public void expireItems(long userId, OffsetDateTime expiredBefore, OffsetDateTime removeBefore) {
        jdbc.update("""
            update trading.cart_product cp set is_selected=false
            from commerce.cart c, auction.auction a
            where cp.cart_id=c.cart_id and c.user_id=? and cp.auction_id=a.auction_id
              and a.status='ENDED' and not a.awaiting_seller_data and coalesce(a.payment_clock_at,a.end_time)<=? and cp.is_selected=true
            """, userId, expiredBefore);
        jdbc.update("""
            delete from trading.cart_product cp using commerce.cart c, auction.auction a
            where cp.cart_id=c.cart_id and c.user_id=? and cp.auction_id=a.auction_id
              and a.status='ENDED' and not a.awaiting_seller_data and coalesce(a.payment_clock_at,a.end_time)<=?
            """, userId, removeBefore);
    }

    public long getOrCreate(long userId) {
        List<Long> ids = jdbc.queryForList("select cart_id from commerce.cart where user_id=? order by cart_id", Long.class, userId);
        if (!ids.isEmpty()) return ids.getFirst();
        return jdbc.queryForObject("insert into commerce.cart(user_id) values (?) returning cart_id", Long.class, userId);
    }

    /** payFrom: mốc bắt đầu tính hạn thanh toán; null khi đang chờ người bán bổ sung dữ liệu (V64) */
    public record Lot(long auctionId, long productId, String status, OffsetDateTime endTime,
                      Long winnerId, BigDecimal price, OffsetDateTime payFrom) {
        public Lot(long auctionId, long productId, String status, OffsetDateTime endTime, Long winnerId, BigDecimal price) {
            this(auctionId, productId, status, endTime, winnerId, price, endTime);
        }
    }

    public Optional<Lot> latestLot(long productId) {
        // Finalized results are authoritative; pre-V4 auctions have no closed_at.
        return jdbc.query("""
            select a.auction_id,a.product_id,a.status,a.end_time,
              case when a.closed_at is not null then a.winner_id else b.user_id end,
              case when a.closed_at is not null then a.hammer_price else b.bid_amount end,
              case when a.awaiting_seller_data then null else coalesce(a.payment_clock_at,a.end_time) end
            from auction.auction a
            left join lateral (
              select user_id,bid_amount from trading.bid where auction_id=a.auction_id and status='VALID'
              order by bid_amount desc,bid_id asc limit 1
            ) b on true
            where a.product_id=? order by a.end_time desc,a.auction_id desc limit 1
            """, (rs, n) -> new Lot(rs.getLong(1), rs.getLong(2), rs.getString(3),
                    rs.getObject(4, OffsetDateTime.class), rs.getObject(5, Long.class), rs.getBigDecimal(6),
                    rs.getObject(7, OffsetDateTime.class)), productId)
                .stream().findFirst();
    }

    public boolean productAvailable(long productId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
            select exists(select 1 from catalog.product where product_id=?
                          and status not in ('INACTIVE','CANCELLED','UNAVAILABLE'))
            """, Boolean.class, productId));
    }

    /** Chỉ sản phẩm đã duyệt (review_status = APPROVED, BR-MOD-01) mới được thêm vào giỏ qua API. */
    public boolean productApproved(long productId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
            select exists(select 1 from catalog.product where product_id=? and review_status='APPROVED')
            """, Boolean.class, productId));
    }

    public boolean ordered(long productId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
            select exists(select 1 from trading.order_product op join commerce.orders o on o.order_id=op.order_id
              where op.product_id=? and upper(o.order_status) not in ('CANCELLED','FAILED','EXPIRED'))
            """, Boolean.class, productId));
    }

    public long add(long cartId, Lot lot) {
        List<Long> existing = jdbc.queryForList(
                "select cart_product_id from trading.cart_product where cart_id=? and product_id=?",
                Long.class, cartId, lot.productId());
        if (!existing.isEmpty()) {
            // A previous auction for this product must never silently become a new purchase.
            Long auctionId = jdbc.queryForObject("select auction_id from trading.cart_product where cart_product_id=?",
                    Long.class, existing.getFirst());
            if (!java.util.Objects.equals(auctionId, lot.auctionId())) {
                throw new com.nexus.backend.common.exception.ApiException(org.springframework.http.HttpStatus.CONFLICT,
                        "This product already belongs to a different cart settlement");
            }
            return existing.getFirst();
        }
        return jdbc.queryForObject("""
            insert into trading.cart_product(cart_id,product_id,auction_id,quantity,unit_price,is_selected)
            values (?,?,?,1,?,true) returning cart_product_id
            """, Long.class, cartId, lot.productId(), lot.auctionId(), lot.price());
    }

    public record Item(long id, long productId, Long auctionId, String name, String condition,
                       String productStatus, String image, String warehouse, int quantity,
                       BigDecimal price, boolean selected) {}

    public List<Item> items(long userId) {
        return jdbc.query("""
            select cp.cart_product_id,cp.product_id,cp.auction_id,p.product_name,p.product_condition,p.status,
              (select pi.image_url from catalog.product_image pi where pi.product_id=p.product_id
               order by pi.is_primary desc,pi.display_order,pi.image_id limit 1) image_url,
              (select w.warehouse_name from catalog.inventory i join catalog.warehouse w on w.warehouse_id=i.warehouse_id
               where i.product_id=p.product_id order by i.inventory_id limit 1) warehouse_name,
              cp.quantity,cp.unit_price,cp.is_selected
            from trading.cart_product cp join commerce.cart c on c.cart_id=cp.cart_id
            join catalog.product p on p.product_id=cp.product_id where c.user_id=? order by cp.cart_product_id
            """, (rs, n) -> new Item(rs.getLong(1), rs.getLong(2), rs.getObject(3, Long.class),
                rs.getString(4),rs.getString(5),rs.getString(6),rs.getString(7),rs.getString(8),
                rs.getInt(9),rs.getBigDecimal(10),rs.getBoolean(11)), userId);
    }

    public void select(long userId, long itemId, boolean selected) {
        jdbc.update("""
            update trading.cart_product cp set is_selected=? from commerce.cart c
            where cp.cart_id=c.cart_id and c.user_id=? and cp.cart_product_id=?
            """, selected, userId, itemId);
    }

    /** Deletes one item, only if it belongs to this buyer's cart. Returns the number of rows removed (0 or 1). */
    public int delete(long userId, long itemId) {
        return jdbc.update("""
            delete from trading.cart_product cp using commerce.cart c
            where cp.cart_id=c.cart_id and c.user_id=? and cp.cart_product_id=?
            """, userId, itemId);
    }

    /**
     * A VNPay payment for this lot is still unconfirmed. Its cart row is kept until the payment settles
     * (CheckoutService.pay keeps the row for external payments), so the lot must not be removed meanwhile.
     */
    public boolean paymentPending(long productId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
            select exists(select 1 from trading.order_product op join commerce.payment p on p.order_id=op.order_id
                          where op.product_id=? and p.status='PENDING')
            """, Boolean.class, productId));
    }

    /** The buyer declined this auction's lot (deposit forfeited), so it can never become payable again. */
    public boolean forfeited(long userId, long auctionId) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
            "select exists(select 1 from auction.auction_deposit where user_id=? and auction_id=? and status='FORFEITED')",
            Boolean.class, userId, auctionId));
    }

    // Lock order matches checkout and auction closing: auction -> deposit -> wallet.
    public void lockLot(long auctionId) {
        jdbc.queryForList("select auction_id from auction.auction where auction_id=? for update", Long.class, auctionId);
    }

    public record HeldDeposit(long id, BigDecimal amount, String status) {}

    public Optional<HeldDeposit> deposit(long userId, long auctionId) {
        return jdbc.query("select deposit_id,required_amount,status from auction.auction_deposit where user_id=? and auction_id=? for update",
                (rs, n) -> new HeldDeposit(rs.getLong(1), rs.getBigDecimal(2), rs.getString(3)), userId, auctionId)
                .stream().findFirst();
    }

    public record WalletHold(long id, BigDecimal held) {}

    public Optional<WalletHold> walletForUpdate(long userId) {
        return jdbc.query("select wallet_id,held_balance from commerce.wallet where user_id=? for update",
                (rs, n) -> new WalletHold(rs.getLong(1), rs.getBigDecimal(2)), userId).stream().findFirst();
    }

}
