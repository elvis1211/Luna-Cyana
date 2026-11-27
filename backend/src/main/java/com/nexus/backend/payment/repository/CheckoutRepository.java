package com.nexus.backend.payment.repository;

import com.nexus.backend.payment.dto.CheckoutModels.*;
import java.math.BigDecimal;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

@Repository
public class CheckoutRepository {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    public CheckoutRepository(JdbcTemplate jdbc, ObjectMapper json) { this.jdbc = jdbc; this.json = json; }
    public record Saved(Session session, String requestHash) {}
    public record Wallet(long id, BigDecimal balance, BigDecimal held, String currency, String status) {}
    public record Deposit(long id, BigDecimal amount, String status) {}

    public Optional<Saved> find(long user, UUID id) {
        return jdbc.query("select snapshot::text,request_hash from commerce.checkout_session where user_id=? and checkout_id=?",
            (r,n) -> new Saved(json.readValue(r.getString(1), Session.class), r.getString(2)), user, id).stream().findFirst();
    }
    public Optional<Session> byKey(long user, UUID key) {
        return jdbc.query("select snapshot::text from commerce.checkout_session where user_id=? and idempotency_key=?",
            (r,n) -> json.readValue(r.getString(1), Session.class), user, key).stream().findFirst();
    }
    public Optional<Session> current(long user) {
        return jdbc.query("select snapshot::text from commerce.checkout_session where user_id=? order by created_at desc,checkout_id desc limit 1",
            (r,n) -> json.readValue(r.getString(1), Session.class), user).stream().findFirst();
    }
    /** Legacy snapshots omitted shipping, but the quoted fee is already committed on their order. */
    public Optional<BigDecimal> shippingForCheckout(UUID checkout) {
        return jdbc.query("select shipping_fee from commerce.orders where checkout_id=? order by order_id limit 1",
            (r,n) -> r.getBigDecimal(1), checkout).stream().filter(Objects::nonNull).findFirst();
    }
    public void create(long user, UUID key, Session session) {
        jdbc.update("insert into commerce.checkout_session(checkout_id,user_id,idempotency_key,snapshot) values (?,?,?,?::jsonb)",
            session.id(), user, key, json.writeValueAsString(session));
    }
    public void complete(Session session, String hash) {
        jdbc.update("update commerce.checkout_session set snapshot=?::jsonb,request_hash=? where checkout_id=?",
            json.writeValueAsString(session), hash, session.id());
    }
    /** Địa chỉ mặc định trong sổ địa chỉ (identity.user_address); chưa có mặc định thì lấy địa chỉ ACTIVE mới nhất. */
    public Address address(long user) {
        return jdbc.query("""
            select receiver_name,receiver_phone,street_detail,province,district,ward from identity.user_address
            where user_id=? and status='ACTIVE' order by is_default desc,address_id desc limit 1
            """, (r,n) -> new Address(r.getString(1),r.getString(2),r.getString(3),r.getString(4),r.getString(5),r.getString(6)),
            user).stream().findFirst().orElse(null);
    }
    public Optional<Wallet> wallet(long user, boolean lock) {
        return jdbc.query("select wallet_id,balance,held_balance,currency,status from commerce.wallet where user_id=?" + (lock ? " for update" : ""),
            (r,n) -> new Wallet(r.getLong(1),r.getBigDecimal(2),r.getBigDecimal(3),r.getString(4),r.getString(5)), user).stream().findFirst();
    }
    // Lock ordering matches auction closing: auction -> deposit -> wallet.
    public void lockLot(long auction, long product) {
        jdbc.queryForList("select auction_id from auction.auction where auction_id=? for update", auction);
        jdbc.queryForList("select product_id from catalog.product where product_id=? for update", product);
    }
    public Optional<Deposit> deposit(long user, long auction) {
        return jdbc.query("select deposit_id,required_amount,status from auction.auction_deposit where user_id=? and auction_id=? for update",
            (r,n) -> new Deposit(r.getLong(1),r.getBigDecimal(2),r.getString(3)), user, auction).stream().findFirst();
    }
    public Optional<Long> inventory(long product) {
        return jdbc.query("""
            select inventory_id from catalog.inventory where product_id=?
              and total_quantity-reserved_quantity-unavailable_quantity>=1 order by inventory_id limit 1 for update
            """, (r,n) -> r.getLong(1), product).stream().findFirst();
    }
    public long order(long user, Session session, Address address, Shipping shipping, BigDecimal total) {
        // Immutable order-only address; never overwrite a buyer's profile address or invent district/ward values.
        long addressId = jdbc.queryForObject("""
            insert into identity.user_address(user_id,receiver_name,receiver_phone,province,district,ward,street_detail,address_type,status)
            values (?,?,?,?,?,?,?,'CHECKOUT_SNAPSHOT','ARCHIVED') returning address_id
            """, Long.class, user,address.name(),address.phone(),address.city(),address.district(),address.ward(),address.street());
        long order = jdbc.queryForObject("""
            insert into commerce.orders(user_id,address_id,order_status,payment_deadline,shipping_fee,tax,subtotal_amount,total_amount,
              address_snapshot,shipping_service,deposit_applied,voucher_code,discount_amount)
            values (?,?,'PAID',?,?,?, ?,?,?::jsonb,?,?,?,?) returning order_id
            """, Long.class,user,addressId,session.expiresAt(),shipping.fee(),session.tax(),session.subtotal(),total,
            json.writeValueAsString(address),shipping.id(),session.depositCredit(),session.voucher(),session.discount());
        jdbc.update("insert into commerce.order_status_history(order_id,status) values (?,'PAID')", order);
        return order;
    }
    /**
     * Module đơn hàng (V34): ghi Seller, trạng thái thanh toán, phương thức, nguồn và checkout cho đơn vừa tạo.
     * order_status vẫn do {@link #order} và {@link #finishAttempt} ghi như cũ; payment_status là cột riêng.
     */
    public void stampOrder(long order, UUID checkout, Long seller, String paymentMethod, String paymentStatus, String source) {
        jdbc.update("update commerce.orders set checkout_id=?,seller_id=?,payment_method_code=?,payment_status=?,source_type=? where order_id=?",
            checkout,seller,paymentMethod,paymentStatus,source,order);
    }
    /** Chủ kho (Seller) của dòng tồn kho. */
    public Optional<Long> seller(long inventory) {
        return jdbc.query("select user_id from catalog.inventory where inventory_id=?",(r,n) -> r.getLong(1),inventory).stream().findFirst();
    }
    /** BUY_NOW khi mọi phiên trong đơn đều chốt bằng Mua ngay (S-25); còn lại AUCTION. */
    public String orderSource(Collection<Long> auctions) {
        if (auctions.isEmpty()) return "AUCTION";
        String marks=String.join(",",Collections.nCopies(auctions.size(),"?"));
        Boolean allBuyNow=jdbc.queryForObject("select coalesce(bool_and(closed_by_buy_now),false) from auction.auction where auction_id in ("+marks+")",
            Boolean.class,auctions.toArray());
        return Boolean.TRUE.equals(allBuyNow)?"BUY_NOW":"AUCTION";
    }
    public void orderItem(long user, long order, long product, long auction, long cartItem, long inventory,
                          BigDecimal price, Map<String,Object> snapshot) {
        orderItem(user,order,product,auction,cartItem,inventory,price,snapshot,true);
    }
    public void orderItem(long user, long order, long product, long auction, long cartItem, long inventory,
                          BigDecimal price, Map<String,Object> snapshot, boolean removeFromCart) {
        jdbc.update("""
            insert into trading.order_product(order_id,product_id,quantity,unit_price,product_snapshot,inventory_id,auction_id,source_type,seller_id)
            select ?,?,1,?,?::jsonb,i.inventory_id,a.auction_id,
                   case when a.closed_by_buy_now then 'BUY_NOW' else 'AUCTION' end,i.user_id
            from auction.auction a join catalog.inventory i on i.product_id=a.product_id
            where a.auction_id=? and a.product_id=? and i.inventory_id=?
            """, order,product,price,json.writeValueAsString(snapshot),auction,product,inventory);
        jdbc.update("insert into commerce.auction_settlement(auction_id,product_id,order_id) values (?,?,?)",auction,product,order);
        jdbc.update("update catalog.inventory set reserved_quantity=reserved_quantity+1 where inventory_id=?",inventory);
        if (removeFromCart) jdbc.update("""
            delete from trading.cart_product cp using commerce.cart c
            where cp.cart_id=c.cart_id and c.user_id=? and cp.cart_product_id=?
            """, user,cartItem);
    }
    public long payment(long order, BigDecimal total) {
        long method = jdbc.queryForObject("select min(method_id) from commerce.payment_method where provider_code='NEXUS_WALLET' and status='ACTIVE'",Long.class);
        long payment = jdbc.queryForObject("""
            insert into commerce.payment(order_id,method_id,amount,currency,status,paid_at)
            values (?, ?, ?, 'VND','SUCCESS',now()) returning payment_id
            """,Long.class,order,method,total);
        jdbc.update("""
            insert into commerce.payment_transaction(payment_id,gateway_txn_ref,txn_type,response_code,response_message)
            values (?,?,'WALLET_SETTLEMENT','00','Wallet settlement completed')
            """,payment,"wallet:"+payment);
        return payment;
    }
    public record Attempt(String reference, UUID checkout, long user, long order, long payment, BigDecimal amount, String state) {}
    public Optional<Attempt> attempt(String reference) {
        return jdbc.query("select * from commerce.vnpay_attempt where reference=?",(r,n) -> new Attempt(r.getString("reference"),
            r.getObject("checkout_id",UUID.class),r.getLong("user_id"),r.getLong("order_id"),r.getLong("payment_id"),
            r.getBigDecimal("amount"),r.getString("state")),reference).stream().findFirst();
    }
    public long pendingPayment(long user, UUID checkout, long order, BigDecimal total, String reference) {
        jdbc.update("update commerce.orders set order_status='PAYMENT_PENDING' where order_id=?",order);
        jdbc.update("update commerce.order_status_history set status='PAYMENT_PENDING' where order_id=?",order);
        long method=jdbc.queryForObject("select min(method_id) from commerce.payment_method where provider_code='VNPAY' and status='ACTIVE'",Long.class);
        long payment=jdbc.queryForObject("insert into commerce.payment(order_id,method_id,amount,currency,status) values (?,?,?,'VND','PENDING') returning payment_id",Long.class,order,method,total);
        jdbc.update("insert into commerce.vnpay_attempt(reference,checkout_id,user_id,order_id,payment_id,amount) values (?,?,?,?,?,?)",reference,checkout,user,order,payment,total);
        return payment;
    }
    public void finishAttempt(Attempt attempt, boolean success, String transaction, String responseCode) {
        String state=success?"SUCCESS":"FAILED";
        jdbc.update("update commerce.vnpay_attempt set state=?,gateway_transaction=? where reference=?",state,success?transaction:null,attempt.reference());
        jdbc.update("update commerce.payment set status=?,paid_at=case when ? then now() else null end where payment_id=?",state,success,attempt.payment());
        jdbc.update("update commerce.orders set order_status=?,payment_status=? where order_id=?",success?"PAID":"FAILED",success?"PAID":"UNPAID",attempt.order());
        jdbc.update("insert into commerce.order_status_history(order_id,status) values (?,?)",attempt.order(),success?"PAID":"FAILED");
        jdbc.update("insert into commerce.payment_transaction(payment_id,gateway_txn_ref,txn_type,response_code,response_message) values (?,?,'VNPAY_IPN',?,?)",
            attempt.payment(),transaction,responseCode,state);
    }
    public void clearCart(long user, List<Map<String,Object>> items) {
        for (var item:items) jdbc.update("delete from trading.cart_product cp using commerce.cart c where cp.cart_id=c.cart_id and c.user_id=? and cp.cart_product_id=?",
            user,com.nexus.backend.cart.service.CartService.parseId("CP",item.get("cart_product_id").toString()));
    }
    /** Đơn thắng đấu giá đã thanh toán xong (ví hoặc VNPay thành công): đánh dấu phiên đã tất toán để Seller / Staff thấy "Đã thanh toán". */
    public void markSettled(long order) {
        jdbc.update("""
            update auction.auction a set settlement_status='COMPLETED'
            from commerce.auction_settlement s where s.auction_id=a.auction_id and s.order_id=?
            """,order);
    }
    public void releaseInventory(long order) {
        jdbc.update("update catalog.inventory i set reserved_quantity=reserved_quantity-op.quantity from trading.order_product op where op.inventory_id=i.inventory_id and op.order_id=?",order);
        jdbc.update("delete from commerce.auction_settlement where order_id=?",order);
    }
    public void consumeExternalDeposit(Wallet wallet, BigDecimal credit, long payment, List<Deposit> deposits) {
        // VNPay collects the remaining amount; only held deposit is consumed from the wallet.
        jdbc.update("update commerce.wallet set held_balance=held_balance-? where wallet_id=?",credit,wallet.id());
        if (credit.signum()>0) jdbc.update("insert into commerce.wallet_transaction(wallet_id,transaction_type,amount,status,payment_id) values (?,'DEPOSIT_APPLIED',?,'SUCCESS',?)",wallet.id(),credit,payment);
        for (Deposit d:deposits) jdbc.update("update auction.auction_deposit set status='CLEARED' where deposit_id=?",d.id());
    }
    public void debit(Wallet wallet, BigDecimal total, BigDecimal deposit, long payment, List<Deposit> deposits) {
        jdbc.update("update commerce.wallet set balance=balance-?,held_balance=held_balance-? where wallet_id=?",total,deposit,wallet.id());
        jdbc.update("""
            insert into commerce.wallet_transaction(wallet_id,transaction_type,amount,status,payment_id)
            values (?,'PAYMENT',?,'SUCCESS',?)
            """,wallet.id(),total,payment);
        if (deposit.signum()>0) jdbc.update("""
            insert into commerce.wallet_transaction(wallet_id,transaction_type,amount,status,payment_id)
            values (?,'DEPOSIT_APPLIED',?,'SUCCESS',?)
            """,wallet.id(),deposit,payment);
        for (Deposit d : deposits) jdbc.update("update auction.auction_deposit set status='CLEARED' where deposit_id=?",d.id());
    }
}
