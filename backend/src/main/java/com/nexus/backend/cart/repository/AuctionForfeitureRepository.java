package com.nexus.backend.cart.repository;

import com.nexus.backend.cart.repository.CartRepository.HeldDeposit;
import com.nexus.backend.cart.repository.CartRepository.WalletHold;
import com.nexus.backend.common.exception.ApiException;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class AuctionForfeitureRepository {
    private final JdbcTemplate jdbc;
    public AuctionForfeitureRepository(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    /** payFrom: mốc bắt đầu tính hạn thanh toán; null khi đang chờ người bán bổ sung dữ liệu (V64) */
    public record Winner(long auction, long product, String status, OffsetDateTime endTime, Long user, OffsetDateTime payFrom) {}

    /** Same authoritative winner/legacy fallback as the cart; never look up a runner-up after a default. */
    public Optional<Winner> winner(long auction) {
        return jdbc.query("""
                select a.auction_id,a.product_id,a.status,a.end_time,
                    case when a.closed_at is not null then a.winner_id else b.user_id end as winner,
                    case when a.awaiting_seller_data then null else coalesce(a.payment_clock_at,a.end_time) end as pay_from
                from auction.auction a left join lateral (
                    select user_id from trading.bid where auction_id=a.auction_id and status='VALID'
                    order by bid_amount desc,bid_id limit 1) b on true
                where a.auction_id=?
                """, (r,n) -> new Winner(r.getLong(1),r.getLong(2),r.getString(3),
                r.getObject(4,OffsetDateTime.class),r.getObject(5,Long.class),r.getObject(6,OffsetDateTime.class)), auction).stream().findFirst();
    }

    public List<Long> overdueAuctions(OffsetDateTime deadline) {
        // Independent of cart rows; pending/successful payments cannot starve the default queue.
        return jdbc.queryForList("""
                select a.auction_id from auction.auction a
                join auction.auction_deposit d on d.auction_id=a.auction_id and d.status='HELD'
                where a.status='ENDED' and not a.awaiting_seller_data and coalesce(a.payment_clock_at,a.end_time)<=?
                  and d.user_id=case when a.closed_at is not null then a.winner_id else (
                      select b.user_id from trading.bid b where b.auction_id=a.auction_id and b.status='VALID'
                      order by b.bid_amount desc,b.bid_id limit 1) end
                  and not exists(select 1 from commerce.deposit_forfeiture f where f.auction_id=a.auction_id)
                  and not (%s)
                  and not exists(select 1 from trading.order_product op join commerce.orders o using(order_id)
                      left join commerce.payment p using(order_id) where op.product_id=a.product_id
                      and (p.status in ('SUCCESS','PENDING') or o.order_status in ('PAID','PROCESSING','SHIPPING','SHIPPED','DELIVERED','COMPLETED')))
                order by a.end_time,a.auction_id
                """.formatted(PAYMENT_ISSUE_UNRESOLVED), Long.class, deadline);
    }

    /**
     * Đặc tả 6.6: lỗi VNPAY / cổng thanh toán / hệ thống không tự phạt, Staff xác minh trước khi tịch thu cọc.
     * Chưa được tịch thu tự động khi: có sự cố đang chờ xác minh hoặc đã xác minh là lỗi cổng; hoặc Winner có lần thanh toán
     * VNPAY thất bại sau khi phiên đóng mà sự cố chưa được job tạo (cùng điều kiện StaffWorkGenerator.incidents()).
     * Chỉ kết luận NOT_GATEWAY_ERROR (lỗi người mua) mới cho tịch thu. Biểu thức dùng alias a = auction.auction.
     */
    /**
     * Winner có lần thanh toán VNPAY thất bại sau khi phiên đóng cho chính đơn chứa lô này (nối vnpay_attempt.order_id qua
     * trading.order_product.auction_id). Trước đây chỉ so user_id nên lỗi thanh toán đơn B bị gán sang phiên A.
     * Dùng chung cho bộ sinh sự cố (StaffWorkGenerator.incidents) và điều kiện chặn tịch thu. Alias a = auction.auction.
     */
    public static final String WINNER_GATEWAY_FAILURE = """
            exists(select 1 from commerce.vnpay_attempt v
                   join trading.order_product op on op.order_id=v.order_id and op.auction_id=a.auction_id
                   where v.user_id=a.winner_id and v.created_at>=coalesce(a.closed_at,a.end_time)
                     and v.state not in ('PENDING','PAID','SUCCESS'))""";

    static final String PAYMENT_ISSUE_UNRESOLVED = """
            exists(select 1 from commerce.payment_incident i where i.auction_id=a.auction_id and i.status<>'NOT_GATEWAY_ERROR')
            or (not exists(select 1 from commerce.payment_incident i where i.auction_id=a.auction_id)
                and %s)""".formatted(WINNER_GATEWAY_FAILURE);

    public boolean paymentIssueUnresolved(long auction) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "select " + PAYMENT_ISSUE_UNRESOLVED + " from auction.auction a where a.auction_id=?", Boolean.class, auction));
    }

    /**
     * Khoá các ví hiện có của hai người theo thứ tự user_id, rồi tạo ví người bán nếu chưa có. Khoá trước theo cùng một thứ tự
     * nên hai giao dịch tịch thu chéo nhau không giữ ví này chờ ví kia; lệnh tạo ví sau đó không phải chờ giao dịch khác.
     */
    public void lockWalletsInOrder(long buyer, long seller) {
        jdbc.queryForList("select wallet_id from commerce.wallet where user_id in (?, ?) order by user_id for update",
                Long.class, Math.min(buyer, seller), Math.max(buyer, seller));
        jdbc.update("insert into commerce.wallet(user_id,balance,held_balance) values (?,0,0) on conflict (user_id) do nothing", seller);
    }

    public boolean alreadyForfeited(long auction) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from commerce.deposit_forfeiture where auction_id=?)", Boolean.class, auction));
    }

    public boolean paidOrPending(long product) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists(select 1 from trading.order_product op join commerce.orders o using(order_id)
                    left join commerce.payment p using(order_id) where op.product_id=?
                    and (p.status in ('SUCCESS','PENDING') or o.order_status in ('PAID','PROCESSING','SHIPPING','SHIPPED','DELIVERED','COMPLETED')))
                """, Boolean.class, product));
    }

    public long seller(long product) {
        // Lock the actual ownership rows until the financial snapshot commits; two vaults of one Seller are valid.
        var sellers = jdbc.queryForList("select user_id from catalog.inventory where product_id=? order by inventory_id for share", Long.class, product)
                .stream().distinct().toList();
        if (sellers.size() != 1) throw conflict("Auction seller is missing or ambiguous; contact support");
        return sellers.getFirst();
    }

    public void record(Winner lot, long buyer, long seller, HeldDeposit deposit, WalletHold wallet,
            BigDecimal sellerPercent, int penalty, String reason, BigDecimal sellerShare, BigDecimal platformShare) {
        jdbc.update("""
                insert into commerce.deposit_forfeiture(auction_id,deposit_id,buyer_id,seller_id,amount,seller_share_percent,penalty_points,reason)
                values (?,?,?,?,?,?,?,?)
                """, lot.auction(),deposit.id(),buyer,seller,deposit.amount(),sellerPercent,penalty,reason);
        int debited = jdbc.update("update commerce.wallet set held_balance=held_balance-? where wallet_id=? and currency='VND' and held_balance>=?",
                deposit.amount(),wallet.id(),deposit.amount());
        if (debited != 1) throw conflict("Held deposit balance or wallet currency is inconsistent. Contact support");
        jdbc.update("insert into commerce.wallet_transaction(wallet_id,transaction_type,amount,status,auction_id) values (?,'DEPOSIT_FORFEIT',?,'SUCCESS',?)",
                wallet.id(),deposit.amount(),lot.auction());
        jdbc.update("""
                insert into commerce.deposit_forfeiture_entry(auction_id,beneficiary,beneficiary_user_id,amount)
                values (?,'SELLER',?,?),(?,'PLATFORM',null,?)
                """, lot.auction(),seller,sellerShare,lot.auction(),platformShare);
        // 70% cọc tịch thu về ví Seller ngay (đặc tả v0.8 mục 6, AT-15); 30% còn lại là doanh thu nền tảng (chỉ ghi sổ)
        if (sellerShare.signum() > 0) {
            jdbc.update("insert into commerce.wallet(user_id,balance,held_balance) values (?,0,0) on conflict (user_id) do nothing", seller);
            long sellerWallet = jdbc.queryForObject("select wallet_id from commerce.wallet where user_id=? for update", Long.class, seller);
            jdbc.update("update commerce.wallet set balance=balance+? where wallet_id=?", sellerShare, sellerWallet);
            jdbc.update("insert into commerce.wallet_transaction(wallet_id,transaction_type,amount,status,auction_id) values (?,'FORFEIT_SHARE',?,'SUCCESS',?)",
                    sellerWallet, sellerShare, lot.auction());
        }
        int changed = jdbc.update("update auction.auction_deposit set status='FORFEITED' where deposit_id=? and status in ('HELD','LOCKED')", deposit.id());
        if (changed != 1) throw conflict("Deposit state changed; retry the operation");
        jdbc.update("update auction.auction set settlement_status='NOT_COMPLETED' where auction_id=?", lot.auction());
        jdbc.update("delete from trading.cart_product where auction_id=?", lot.auction());
        // Ready checkouts hold no stock/payment. Invalidate their snapshot without inventing an order or a new UI state.
        jdbc.update("""
                update commerce.checkout_session cs set snapshot=jsonb_set(snapshot,'{status}','"failed"'::jsonb)
                where user_id=? and snapshot->>'status'='ready' and exists (
                    select 1 from jsonb_array_elements(cs.snapshot->'items') item where item->>'lot_number'=?)
                """, buyer, Long.toString(lot.auction()));
    }

    private static ApiException conflict(String message) { return new ApiException(HttpStatus.CONFLICT,message); }
}
