package com.nexus.backend.order.repository;

import com.nexus.backend.payment.dto.CheckoutModels.Address;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

/**
 * SQL cho đặt mua giá cố định (đơn DIRECT_SALE). Giữ hàng là MỘT câu UPDATE có điều kiện tồn kho, nên kiểm tồn và
 * giữ hàng không tách rời: hai Buyer cùng mua món cuối thì chỉ một câu cập nhật được dòng tồn kho.
 * Thứ tự khoá dùng chung: users (Buyer) -> orders -> inventory.
 */
@Repository
public class DirectOrderRepository {

    public static final String SOURCE = "DIRECT_SALE";
    public static final String STATUS_PAYMENT_PENDING = "PAYMENT_PENDING";
    public static final String STATUS_PENDING_CONFIRMATION = "PENDING_CONFIRMATION";
    public static final String STATUS_EXPIRED = "EXPIRED";
    public static final String STATUS_CANCELLED = "CANCELLED";
    /** Mã nhà cung cấp của Ví Luna Cyana trong commerce.payment_method / orders.payment_method_code */
    public static final String PROVIDER_WALLET = "NEXUS_WALLET";

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public DirectOrderRepository(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    // ------------------------------------------------------------------ Buyer, sản phẩm, tồn kho

    /** Trạng thái tài khoản Buyer, đồng thời khoá dòng user để các request đặt mua của cùng Buyer chạy lần lượt. */
    public record BuyerState(boolean buyer, boolean verified, boolean locked) {
    }

    public Optional<BuyerState> lockBuyer(long userId) {
        return jdbc.query("""
                select u.is_verified, u.is_locked,
                       exists(select 1 from identity.role_user ru join identity.role r on r.role_id = ru.role_id
                              where ru.user_id = u.user_id and upper(r.role_name) = 'BUYER')
                from identity.users u where u.user_id = ? for no key update""",
                (r, n) -> new BuyerState(r.getBoolean(3), r.getBoolean(1), r.getBoolean(2)), userId).stream().findFirst();
    }

    public record Product(long id, String name, BigDecimal price, String status, String reviewStatus, String salesChannel) {
    }

    public Optional<Product> product(long productId) {
        return jdbc.query("""
                select product_id, product_name, price, status, review_status, sales_channel
                from catalog.product where product_id = ?""",
                (r, n) -> new Product(r.getLong(1), r.getString(2), r.getBigDecimal(3), r.getString(4), r.getString(5),
                        r.getString(6)), productId).stream().findFirst();
    }

    /** Buyer là chủ một dòng tồn kho của sản phẩm (Seller tự mua hàng của mình). */
    public boolean ownsProduct(long userId, long productId) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "select exists(select 1 from catalog.inventory where product_id = ? and user_id = ?)",
                Boolean.class, productId, userId));
    }

    /** Số lượng còn bán được (chỉ để báo giá; đặt mua dùng {@link #reserve}). */
    public long available(long productId) {
        Long n = jdbc.queryForObject("""
                select coalesce(sum(greatest(total_quantity - reserved_quantity - unavailable_quantity, 0)), 0)
                from catalog.inventory where product_id = ?""", Long.class, productId);
        return n == null ? 0 : n;
    }

    /** Dòng tồn kho vừa được giữ hàng và Seller (chủ kho) của nó. */
    public record Reserved(long inventoryId, long sellerId) {
    }

    /** Choose a fulfilment warehouse without holding its row lock during the GHN request. */
    public Optional<Reserved> fulfilmentInventory(long productId, int quantity) {
        return jdbc.query("""
                select inventory_id,user_id from catalog.inventory
                where product_id=? and total_quantity-reserved_quantity-unavailable_quantity>=?
                order by inventory_id limit 1
                """, (r,n) -> new Reserved(r.getLong(1),r.getLong(2)), productId,quantity).stream().findFirst();
    }

    /** Reserve exactly the inventory used for the quote. A competing purchase returns empty, never another warehouse. */
    public Optional<Reserved> reserve(long productId, int quantity, long inventoryId) {
        return jdbc.query("""
                update catalog.inventory i set reserved_quantity = i.reserved_quantity + ?
                where i.inventory_id = ? and i.product_id = ?
                  and i.total_quantity - i.reserved_quantity - i.unavailable_quantity >= ?
                returning i.inventory_id, i.user_id""",
                (r, n) -> new Reserved(r.getLong(1), r.getLong(2)), quantity, inventoryId, productId, quantity)
                .stream().findFirst();
    }

    /** Trả hàng đã giữ của đơn về kho. Người gọi đã khoá dòng đơn và kiểm tra trạng thái nên không trả hai lần. */
    public void release(long orderId) {
        jdbc.update("""
                update catalog.inventory i set reserved_quantity = greatest(i.reserved_quantity - op.quantity, 0)
                from trading.order_product op
                where op.order_id = ? and op.inventory_id = i.inventory_id""", orderId);
    }

    // ------------------------------------------------------------------ đơn

    public record NewOrder(long buyerId, long sellerId, long inventoryId, Product product, int quantity, Address address,
                           BigDecimal shippingFee, BigDecimal platformFee, String paymentMethod, String orderStatus,
                           String paymentStatus, OffsetDateTime paymentDeadline, UUID idempotencyKey) {
        BigDecimal subtotal() {
            return product.price().multiply(BigDecimal.valueOf(quantity));
        }

        BigDecimal total() {
            return subtotal().add(shippingFee);
        }
    }

    /** Tạo đơn (một dòng hàng), lịch sử trạng thái và địa chỉ giao bất biến của đơn. Trả order_id. */
    public long createOrder(NewOrder o) {
        long addressId = jdbc.queryForObject("""
                insert into identity.user_address(user_id,receiver_name,receiver_phone,province,district,ward,street_detail,address_type,status)
                values (?,?,?,?,?,?,?,'CHECKOUT_SNAPSHOT','ARCHIVED') returning address_id""", Long.class,
                o.buyerId(), o.address().name(), o.address().phone(), o.address().city(), o.address().district(),
                o.address().ward(), o.address().street());
        long orderId = jdbc.queryForObject("""
                insert into commerce.orders(user_id,address_id,order_status,payment_deadline,shipping_fee,tax,subtotal_amount,
                    total_amount,address_snapshot,shipping_service,seller_id,payment_status,source_type,payment_method_code,
                    platform_fee,idempotency_key)
                values (?,?,?,?,?,0,?,?,?::jsonb,'ghn',?,?,?,?,?,?) returning order_id""", Long.class,
                o.buyerId(), addressId, o.orderStatus(), o.paymentDeadline(), o.shippingFee(), o.subtotal(), o.total(),
                json.writeValueAsString(o.address()), o.sellerId(), o.paymentStatus(), SOURCE, o.paymentMethod(),
                o.platformFee(), o.idempotencyKey());
        jdbc.update("""
                insert into trading.order_product(order_id,product_id,quantity,unit_price,product_snapshot,inventory_id,source_type,seller_id)
                values (?,?,?,?,?::jsonb,?,?,?)""", orderId, o.product().id(), o.quantity(), o.product().price(),
                json.writeValueAsString(snapshot(o.product(), o.quantity())), o.inventoryId(), SOURCE, o.sellerId());
        history(orderId, o.orderStatus(), "BUYER", o.buyerId(), null);
        return orderId;
    }

    /** Một dòng hàng đã giữ của đơn đặt từ giỏ */
    public record NewLine(Product product, int quantity, long inventoryId) {
        public BigDecimal subtotal() {
            return product.price().multiply(BigDecimal.valueOf(quantity));
        }
    }

    /**
     * Đơn của một Seller trong một lần thanh toán giỏ (mục 4.1): nhiều dòng hàng, gắn checkout_group. Idempotency-Key nằm ở nhóm,
     * không ở từng đơn. Trả order_id.
     */
    public long createCartOrder(long buyerId, long sellerId, List<NewLine> lines, Address address, BigDecimal shippingFee,
                                BigDecimal platformFee, String paymentMethod, String orderStatus, String paymentStatus,
                                OffsetDateTime paymentDeadline, long groupId) {
        BigDecimal subtotal = lines.stream().map(NewLine::subtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
        long addressId = jdbc.queryForObject("""
                insert into identity.user_address(user_id,receiver_name,receiver_phone,province,district,ward,street_detail,address_type,status)
                values (?,?,?,?,?,?,?,'CHECKOUT_SNAPSHOT','ARCHIVED') returning address_id""", Long.class,
                buyerId, address.name(), address.phone(), address.city(), address.district(), address.ward(), address.street());
        long orderId = jdbc.queryForObject("""
                insert into commerce.orders(user_id,address_id,order_status,payment_deadline,shipping_fee,tax,subtotal_amount,
                    total_amount,address_snapshot,shipping_service,seller_id,payment_status,source_type,payment_method_code,
                    platform_fee,checkout_group_id)
                values (?,?,?,?,?,0,?,?,?::jsonb,'ghn',?,?,?,?,?,?) returning order_id""", Long.class,
                buyerId, addressId, orderStatus, paymentDeadline, shippingFee, subtotal, subtotal.add(shippingFee),
                json.writeValueAsString(address), sellerId, paymentStatus, SOURCE, paymentMethod, platformFee, groupId);
        for (NewLine line : lines) {
            jdbc.update("""
                    insert into trading.order_product(order_id,product_id,quantity,unit_price,product_snapshot,inventory_id,source_type,seller_id)
                    values (?,?,?,?,?::jsonb,?,?,?)""", orderId, line.product().id(), line.quantity(), line.product().price(),
                    json.writeValueAsString(snapshot(line.product(), line.quantity())), line.inventoryId(), SOURCE, sellerId);
        }
        history(orderId, orderStatus, "BUYER", buyerId, "Checkout group " + groupId);
        return orderId;
    }

    /**
     * Bản sao sản phẩm lúc đặt (v0.8 mục 3.4, BR-MOD-04): giá và nội dung (mô tả, tình trạng, brand, serial, ảnh) để làm
     * chứng cứ khi khiếu nại, không đổi theo các lần Seller sửa sản phẩm sau đó.
     */
    private Map<String, Object> snapshot(Product product, int quantity) {
        Map<String, Object> s = new java.util.LinkedHashMap<>();
        s.put("product_id", "PRD-" + product.id());
        s.put("product_name", product.name());
        s.put("unit_price", product.price());
        s.put("quantity", quantity);
        jdbc.query("""
                select description, product_condition, product_branch, serial_number from catalog.product where product_id = ?""",
                rs -> {
                    s.put("description", rs.getString(1));
                    s.put("product_condition", rs.getString(2));
                    s.put("product_branch", rs.getString(3));
                    s.put("serial_number", rs.getString(4));
                }, product.id());
        s.put("image_urls", jdbc.queryForList("""
                select image_url from catalog.product_image where product_id = ? order by is_primary desc, display_order, image_id""",
                String.class, product.id()));
        return s;
    }

    public void history(long orderId, String status, String actorType, Long actorId, String reason) {
        jdbc.update("insert into commerce.order_status_history(order_id,status,actor_type,actor_id,reason) values (?,?,?,?,?)",
                orderId, status, actorType, actorId, reason);
    }

    /**
     * Tổng nợ đang mở của Buyer (phí ship hoàn khi từ chối nhận COD) CHƯA được đơn còn hiệu lực nào giữ chỗ, cộng vào lần thanh toán
     * sau (BR-COD-01). ORD-03: khoản đã được đơn khác cộng vào thì không cộng lần nữa.
     */
    public BigDecimal openDebt(long buyerId) {
        BigDecimal d = jdbc.queryForObject("select coalesce(sum(amount), 0) from commerce.buyer_debt d where d.buyer_id = ? and d.status = 'OPEN' and "
                + FREE_DEBT, BigDecimal.class, buyerId);
        return d == null ? BigDecimal.ZERO : d;
    }

    /** Khoản nợ mở chưa bị đơn còn hiệu lực giữ chỗ (đơn giữ chỗ đã huỷ / hết hạn / thất bại / giao thất bại thì nợ dùng lại được) */
    static final String FREE_DEBT = "(d.reserved_order_id is null or exists (select 1 from commerce.orders r where r.order_id = d.reserved_order_id"
            + " and r.order_status in ('CANCELLED', 'EXPIRED', 'FAILED', 'RETURNING', 'RETURNED')))";

    /**
     * Ghi phần nợ cũ đã cộng vào đơn và giữ chỗ các khoản nợ đó cho đơn này (khoá dòng nợ). Số giữ được phải đúng số đã báo cho
     * Buyer; đơn khác vừa giữ trước (đặt đồng thời) thì 409 để Buyer xem lại tổng.
     */
    public void attachDebt(long orderId, BigDecimal debt) {
        BigDecimal reserved = jdbc.queryForList("update commerce.buyer_debt d set reserved_order_id = o.order_id from commerce.orders o"
                + " where o.order_id = ? and d.buyer_id = o.user_id and d.status = 'OPEN' and " + FREE_DEBT + " returning d.amount",
                BigDecimal.class, orderId).stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        if (reserved.compareTo(debt) != 0) {
            throw new com.nexus.backend.common.exception.ApiException(org.springframework.http.HttpStatus.CONFLICT,
                    "Khoản nợ cũ vừa thay đổi (đã được cộng vào đơn khác). Vui lòng xem lại tổng tiền và đặt lại.");
        }
        jdbc.update("update commerce.orders set total_amount = total_amount + ?, debt_collected = ? where order_id = ?", debt, debt, orderId);
    }

    /** Đơn có cộng nợ đã được thanh toán: tất toán đúng các khoản nợ đơn này đã giữ chỗ (không đụng nợ của đơn khác) */
    public void settleDebts(long orderId) {
        jdbc.update("""
                update commerce.buyer_debt d set status = 'SETTLED', settled_order_id = ?, settled_at = now()
                where d.reserved_order_id = ? and d.status = 'OPEN'""", orderId, orderId);
    }

    public Optional<Long> orderByKey(long buyerId, UUID key) {
        return jdbc.queryForList("select order_id from commerce.orders where user_id = ? and idempotency_key = ?",
                Long.class, buyerId, key).stream().findFirst();
    }

    public record OrderRow(long id, long buyerId, String sourceType, String orderStatus, String paymentStatus,
                           String paymentMethod, BigDecimal total, OffsetDateTime paymentDeadline) {
    }

    /** Khoá dòng đơn tới hết transaction (IPN, thanh toán lại, job hết hạn dùng chung khoá này). */
    public Optional<OrderRow> lockOrder(long orderId) {
        return jdbc.query("""
                select order_id,user_id,source_type,order_status,payment_status,payment_method_code,total_amount,payment_deadline
                from commerce.orders where order_id = ? for update""",
                (r, n) -> new OrderRow(r.getLong(1), r.getLong(2), r.getString(3), r.getString(4), r.getString(5),
                        r.getString(6), r.getBigDecimal(7), r.getObject(8, OffsetDateTime.class)), orderId)
                .stream().findFirst();
    }

    public void setStatus(long orderId, String orderStatus, String paymentStatus) {
        jdbc.update("update commerce.orders set order_status = ?, payment_status = ? where order_id = ?",
                orderStatus, paymentStatus, orderId);
    }

    /** Đơn bán trực tiếp hết hạn giữ hàng mà chưa thanh toán (không khoá; job khoá từng đơn sau). */
    public List<Long> dueHolds(OffsetDateTime now, int limit) {
        return jdbc.queryForList("""
                select order_id from commerce.orders
                where source_type = 'DIRECT_SALE' and order_status = 'PAYMENT_PENDING' and payment_deadline <= ?
                  and checkout_group_id is null -- đơn đặt từ giỏ hết hạn theo nhóm (DirectCartService)
                order by payment_deadline, order_id limit ?""", Long.class, now, limit);
    }

    // ------------------------------------------------------------------ thanh toán

    public long payment(long orderId, String providerCode, BigDecimal amount, String status) {
        Long method = jdbc.queryForObject(
                "select min(method_id) from commerce.payment_method where provider_code = ? and status = 'ACTIVE'",
                Long.class, providerCode);
        if (method == null) {
            throw new IllegalStateException("Payment method " + providerCode + " is not configured");
        }
        return jdbc.queryForObject("""
                insert into commerce.payment(order_id,method_id,amount,currency,status) values (?,?,?,'VND',?)
                returning payment_id""", Long.class, orderId, method, amount, status);
    }

    // ------------------------------------------------------------------ Ví Luna Cyana

    /** Số dư ví khả dụng (không gồm tiền cọc đang khoá); chưa có ví thì 0. Không khoá, dùng để báo lỗi sớm. */
    public BigDecimal walletBalance(long buyerId) {
        return jdbc.queryForList("select balance from commerce.wallet where user_id = ?", BigDecimal.class, buyerId)
                .stream().findFirst().orElse(BigDecimal.ZERO);
    }

    /**
     * Trừ ví cho một khoản thanh toán đơn (khoá dòng ví): thiếu số dư → 402, ví không hoạt động → 409.
     * Ghi sổ PAYMENT gắn payment_id (mỗi payment chỉ một lần, chỉ mục idx_wallet_payment_entry).
     */
    public void chargeWallet(long buyerId, long paymentId, BigDecimal amount) {
        var wallet = jdbc.queryForList("select wallet_id, balance, status, currency from commerce.wallet where user_id = ? for update", buyerId)
                .stream().findFirst().orElse(null);
        if (wallet == null || ((BigDecimal) wallet.get("balance")).compareTo(amount) < 0) {
            throw new com.nexus.backend.common.exception.ApiException(org.springframework.http.HttpStatus.PAYMENT_REQUIRED, "Insufficient wallet balance");
        }
        if (!"ACTIVE".equals(wallet.get("status")) || !"VND".equals(wallet.get("currency"))) {
            throw new com.nexus.backend.common.exception.ApiException(org.springframework.http.HttpStatus.CONFLICT, "Your VND wallet is not active");
        }
        long walletId = ((Number) wallet.get("wallet_id")).longValue();
        jdbc.update("update commerce.wallet set balance = balance - ? where wallet_id = ?", amount, walletId);
        jdbc.update("""
                insert into commerce.wallet_transaction(wallet_id,transaction_type,amount,status,payment_id)
                values (?,'PAYMENT',?,'SUCCESS',?)""", walletId, amount, paymentId);
    }

    // ------------------------------------------------------------------ đơn VNPAY đang giữ hàng

    /** Đơn VNPAY chính Buyer đặt đang chờ thanh toán và giữ sản phẩm này (đơn lẻ hoặc trong nhóm giỏ) */
    public record PendingHold(long orderId, Long groupId, OffsetDateTime deadline) {
    }

    public Optional<PendingHold> pendingHold(long buyerId, long productId) {
        return jdbc.query("""
                select o.order_id, o.checkout_group_id, o.payment_deadline from commerce.orders o
                join trading.order_product op on op.order_id = o.order_id
                where o.user_id = ? and op.product_id = ? and o.source_type = 'DIRECT_SALE' and o.order_status = 'PAYMENT_PENDING'
                order by o.payment_deadline desc, o.order_id desc limit 1""",
                (r, n) -> new PendingHold(r.getLong(1), (Long) r.getObject(2, Long.class), r.getObject(3, OffsetDateTime.class)),
                buyerId, productId).stream().findFirst();
    }

    /** Buyer tự huỷ đơn VNPAY đang chờ thanh toán: ghi người huỷ, lý do và mốc trả hàng (hàng đã trả bằng {@link #release}) */
    public void cancelPending(long orderId, String reason) {
        jdbc.update("""
                update commerce.orders set order_status = 'CANCELLED', payment_status = 'UNPAID', cancelled_at = now(),
                       cancelled_by = 'BUYER', cancel_reason = ?, platform_fee = 0, stock_released_at = coalesce(stock_released_at, now())
                where order_id = ?""", reason, orderId);
    }

    /** Đơn thuộc một nhóm thanh toán giỏ (VNPAY trả theo nhóm, không thanh toán lại từng đơn) */
    public boolean inCheckoutGroup(long orderId) {
        return jdbc.queryForObject("select checkout_group_id is not null from commerce.orders where order_id = ?", Boolean.class, orderId);
    }

    public long checkoutGroupOf(long orderId) {
        return jdbc.queryForObject("select checkout_group_id from commerce.orders where order_id = ?", Long.class, orderId);
    }

    public long paymentOf(long orderId) {
        return jdbc.queryForObject("select min(payment_id) from commerce.payment where order_id = ?", Long.class, orderId);
    }

    public void setPayment(long paymentId, String status, boolean paid) {
        jdbc.update("update commerce.payment set status = ?, paid_at = case when ? then now() else paid_at end where payment_id = ?",
                status, paid, paymentId);
    }

    public void paymentTransaction(long paymentId, String reference, String type, String code, String message) {
        jdbc.update("""
                insert into commerce.payment_transaction(payment_id,gateway_txn_ref,txn_type,response_code,response_message)
                values (?,?,?,?,?)""", paymentId, reference, type, code, message);
    }

    public record Attempt(String reference, long orderId, long paymentId, long userId, BigDecimal amount, String paymentUrl,
                          String state) {
    }

    private static final String ATTEMPT_COLUMNS = "reference,order_id,payment_id,user_id,amount,payment_url,state";

    private static Attempt attempt(java.sql.ResultSet r, int n) throws java.sql.SQLException {
        return new Attempt(r.getString(1), r.getLong(2), r.getLong(3), r.getLong(4), r.getBigDecimal(5), r.getString(6),
                r.getString(7));
    }

    public void createAttempt(String reference, long orderId, long paymentId, long userId, BigDecimal amount, String url) {
        jdbc.update("""
                insert into commerce.direct_payment_attempt(reference,order_id,payment_id,user_id,amount,payment_url)
                values (?,?,?,?,?,?)""", reference, orderId, paymentId, userId, amount, url);
    }

    public Optional<Attempt> attempt(String reference) {
        return jdbc.query("select " + ATTEMPT_COLUMNS + " from commerce.direct_payment_attempt where reference = ?",
                DirectOrderRepository::attempt, reference).stream().findFirst();
    }

    /** Lần mở VNPAY mới nhất còn chờ của đơn (để gửi lại cùng Idempotency-Key trả đúng link). */
    public Optional<Attempt> latestOpenAttempt(long orderId) {
        return jdbc.query("select " + ATTEMPT_COLUMNS + """
                 from commerce.direct_payment_attempt where order_id = ? and state = 'PENDING'
                order by created_at desc, reference desc limit 1""", DirectOrderRepository::attempt, orderId)
                .stream().findFirst();
    }

    /** Các lần mở VNPAY chưa có kết quả cuối (PENDING hoặc đã bị thay bằng lần thanh toán lại). */
    public List<Attempt> unresolvedAttempts(long orderId) {
        return jdbc.query("select " + ATTEMPT_COLUMNS + """
                 from commerce.direct_payment_attempt where order_id = ? and state in ('PENDING','SUPERSEDED')
                order by created_at""", DirectOrderRepository::attempt, orderId);
    }

    public void supersedeOpenAttempts(long orderId) {
        jdbc.update("update commerce.direct_payment_attempt set state = 'SUPERSEDED' where order_id = ? and state = 'PENDING'",
                orderId);
    }

    public void finishAttempt(String reference, String state, String transaction, String code) {
        jdbc.update("""
                update commerce.direct_payment_attempt set state = ?, gateway_transaction = ?, response_code = ?, finished_at = now()
                where reference = ?""", state, transaction, code, reference);
    }

    public void expireAttempts(long orderId) {
        jdbc.update("""
                update commerce.direct_payment_attempt set state = 'EXPIRED', finished_at = now()
                where order_id = ? and state in ('PENDING','SUPERSEDED')""", orderId);
    }
}
