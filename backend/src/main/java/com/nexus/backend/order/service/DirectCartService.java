package com.nexus.backend.order.service;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.order.repository.DirectOrderRepository;
import com.nexus.backend.order.repository.DirectOrderRepository.NewLine;
import com.nexus.backend.order.repository.DirectOrderRepository.Product;
import com.nexus.backend.payment.dto.CheckoutModels.Address;
import com.nexus.backend.payment.service.GhnService;
import com.nexus.backend.payment.service.VnpayGateway;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Giỏ hàng Mua trên sàn nhiều sản phẩm, nhiều Seller (đặc tả v0.8 mục 4.1, BR-CART-01).
 * <ul>
 *   <li>Giỏ chỉ chứa sản phẩm Kho bán trực tiếp đã duyệt; tồn kho kiểm lúc báo giá và giữ lúc đặt.</li>
 *   <li>Thanh toán tách thành một đơn cho mỗi Seller: mỗi đơn có phí ship GHN, phí 6% + 3.000đ, payment, xác nhận, giao, hủy,
 *       trả hàng, giải ngân riêng (dùng chung vòng đời đơn của DirectOrderLifecycleService).</li>
 *   <li>VNPAY: một lần thanh toán cho cả nhóm (mã tiền tố {@value #GROUP_PREFIX}), giữ hàng 15 phút cho mọi đơn; IPN ghi nhận
 *       từng đơn; hoàn tiền về sau theo từng đơn. COD: mỗi đơn thu riêng, chờ Seller xác nhận ngay.</li>
 *   <li>Nợ cũ của Buyer (từ chối nhận COD) cộng vào đơn đầu tiên của nhóm.</li>
 * </ul>
 */
@Slf4j
@Service
public class DirectCartService {

    /** Tiền tố mã giao dịch VNPAY của nhóm thanh toán giỏ (khác "DS" của đơn lẻ và "T" của nạp ví). */
    public static final String GROUP_PREFIX = "DG";
    public static final String GROUP_ID_PREFIX = "CKG";
    private static final int MAX_LINES = 50;
    private static final int MAX_QUANTITY = 100;

    private final JdbcTemplate jdbc;
    private final DirectOrderRepository orders;
    private final DirectOrderService directOrders;
    private final OrderService orderViews;
    private final GhnService ghn;
    private final VnpayGateway vnpay;
    private final long holdMinutes;
    private final long expiryGraceMinutes;

    @org.springframework.beans.factory.annotation.Autowired
    private LatePaymentRefund lateRefund;

    public DirectCartService(JdbcTemplate jdbc, DirectOrderRepository orders, DirectOrderService directOrders, OrderService orderViews,
                             GhnService ghn, VnpayGateway vnpay,
                             @Value("${app.order.direct-sale.hold-minutes:15}") long holdMinutes,
                             @Value("${app.order.direct-sale.expiry-grace-minutes:10}") long expiryGraceMinutes) {
        this.jdbc = jdbc;
        this.orders = orders;
        this.directOrders = directOrders;
        this.orderViews = orderViews;
        this.ghn = ghn;
        this.vnpay = vnpay;
        this.holdMinutes = holdMinutes;
        this.expiryGraceMinutes = expiryGraceMinutes;
    }

    public record Line(String productId, Integer quantity) {
    }

    // ================================================================== giỏ

    @Transactional
    public Map<String, Object> cart(long buyerId) {
        requireBuyer(buyerId);
        return view(buyerId);
    }

    /** Thêm vào giỏ: đã có thì cộng dồn số lượng; vượt tồn kho khả dụng thì 409. */
    @Transactional
    public Map<String, Object> add(long buyerId, String productId, Integer quantity) {
        requireBuyer(buyerId);
        Product product = purchasable(buyerId, parseProduct(productId));
        int qty = quantity == null ? 1 : quantity;
        requireQuantity(qty);
        int existing = jdbc.queryForList("select quantity from commerce.direct_cart_item where user_id = ? and product_id = ?",
                Integer.class, buyerId, product.id()).stream().findFirst().orElse(0);
        if (existing == 0 && jdbc.queryForObject("select count(*) from commerce.direct_cart_item where user_id = ?", Long.class, buyerId) >= MAX_LINES) {
            throw new ApiException(HttpStatus.CONFLICT, "Cart can hold at most " + MAX_LINES + " products");
        }
        setQuantity(buyerId, product.id(), existing + qty);
        return view(buyerId);
    }

    @Transactional
    public Map<String, Object> update(long buyerId, String productId, Integer quantity) {
        requireBuyer(buyerId);
        long id = parseProduct(productId);
        if (jdbc.queryForObject("select count(*) from commerce.direct_cart_item where user_id = ? and product_id = ?", Long.class, buyerId, id) == 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Product is not in the cart");
        }
        if (quantity == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "quantity is required");
        }
        if (quantity == 0) {
            jdbc.update("delete from commerce.direct_cart_item where user_id = ? and product_id = ?", buyerId, id);
            return view(buyerId);
        }
        requireQuantity(quantity);
        purchasable(buyerId, id);
        setQuantity(buyerId, id, quantity);
        return view(buyerId);
    }

    @Transactional
    public Map<String, Object> remove(long buyerId, String productId) {
        requireBuyer(buyerId);
        jdbc.update("delete from commerce.direct_cart_item where user_id = ? and product_id = ?", buyerId, parseProduct(productId));
        return view(buyerId);
    }

    private void setQuantity(long buyerId, long productId, int quantity) {
        requireQuantity(quantity);
        if (orders.available(productId) < quantity) {
            throw new ApiException(HttpStatus.CONFLICT, DirectOrderService.MSG_OUT_OF_STOCK);
        }
        jdbc.update("""
                insert into commerce.direct_cart_item (user_id, product_id, quantity) values (?, ?, ?)
                on conflict (user_id, product_id) do update set quantity = excluded.quantity, updated_at = now()""",
                buyerId, productId, quantity);
    }

    /** Giỏ nhóm theo Seller; mỗi dòng báo còn mua được không (hết hàng / ngừng bán thì Buyer phải bỏ ra trước khi đặt). */
    private Map<String, Object> view(long buyerId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select c.product_id, c.quantity, c.added_at, p.product_name, p.price, p.status, p.review_status, p.sales_channel,
                       (select i.user_id from catalog.inventory i where i.product_id = p.product_id order by i.inventory_id limit 1) as seller_id,
                       (select coalesce(pr.full_name, u.user_name) from catalog.inventory i join identity.users u on u.user_id = i.user_id
                        left join identity.profile pr on pr.user_id = i.user_id where i.product_id = p.product_id order by i.inventory_id limit 1) as seller_name,
                       (select coalesce(sum(i.total_quantity - i.reserved_quantity - i.unavailable_quantity), 0) from catalog.inventory i
                        where i.product_id = p.product_id) as available,
                       (select im.image_url from catalog.product_image im where im.product_id = p.product_id
                        order by im.is_primary desc, im.display_order, im.image_id limit 1) as image_url,
                       %s as measured
                from commerce.direct_cart_item c join catalog.product p on p.product_id = c.product_id
                where c.user_id = ? order by c.added_at, c.cart_item_id""".formatted(MEASURED), buyerId);
        Map<Object, Map<String, Object>> sellers = new LinkedHashMap<>();
        BigDecimal subtotal = BigDecimal.ZERO;
        int count = 0;
        for (Map<String, Object> r : rows) {
            boolean forSale = "APPROVED".equals(r.get("review_status")) && DirectOrderRepository.SOURCE.equals(r.get("sales_channel"))
                    && "ACTIVE".equals(r.get("status"));
            int qty = ((Number) r.get("quantity")).intValue();
            long available = ((Number) r.get("available")).longValue();
            // Thiếu số đo đóng gói thì chưa báo được phí GHN: đánh dấu ngay trong giỏ thay vì để Buyer tới bước báo phí mới biết
            boolean measured = Boolean.TRUE.equals(r.get("measured"));
            boolean ok = forSale && measured && available >= qty;
            BigDecimal price = (BigDecimal) r.get("price");
            BigDecimal line = price == null ? BigDecimal.ZERO : price.multiply(BigDecimal.valueOf(qty));
            Map<String, Object> group = sellers.computeIfAbsent(r.get("seller_id"), k -> {
                Map<String, Object> g = new LinkedHashMap<>();
                g.put("seller_id", k == null ? null : PublicId.format(PublicId.USER, ((Number) k).longValue()));
                g.put("seller_name", r.get("seller_name"));
                g.put("items", new ArrayList<Map<String, Object>>());
                g.put("subtotal", BigDecimal.ZERO);
                return g;
            });
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("product_id", PublicId.format(PublicId.PRODUCT, ((Number) r.get("product_id")).longValue()));
            item.put("product_name", r.get("product_name"));
            item.put("image_url", r.get("image_url"));
            item.put("unit_price", price);
            item.put("quantity", qty);
            item.put("line_total", line);
            item.put("available", available);
            item.put("purchasable", ok);
            item.put("issue", !forSale ? "NOT_FOR_SALE" : !measured ? "MISSING_PARCEL_DATA" : available < qty ? "OUT_OF_STOCK" : null);
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> items = (List<Map<String, Object>>) group.get("items");
            items.add(item);
            if (ok) {
                group.put("subtotal", ((BigDecimal) group.get("subtotal")).add(line));
                subtotal = subtotal.add(line);
                count += qty;
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("sellers", new ArrayList<>(sellers.values()));
        out.put("item_count", count);
        out.put("subtotal", subtotal);
        return out;
    }

    // ================================================================== báo giá / đặt

    /** Một đơn dự kiến của một Seller */
    private record Draft(long sellerId, List<NewLine> lines, BigDecimal subtotal, BigDecimal shipping) {
    }

    /**
     * Dựng các đơn theo Seller từ danh sách dòng (rỗng = mọi dòng trong giỏ), chưa giữ hàng.
     * Phí ship báo GHN theo từng đơn (các dòng cùng kho gộp kiện).
     */
    private List<Draft> drafts(long buyerId, List<Line> requested, Address address) {
        Map<Long, Integer> wanted = new LinkedHashMap<>();
        if (requested == null || requested.isEmpty()) {
            jdbc.query("select product_id, quantity from commerce.direct_cart_item where user_id = ? order by added_at, cart_item_id",
                    rs -> {
                        wanted.put(rs.getLong(1), rs.getInt(2));
                    }, buyerId);
        } else {
            for (Line l : requested) {
                long id = parseProduct(l.productId());
                int q = l.quantity() == null ? 1 : l.quantity();
                requireQuantity(q);
                wanted.merge(id, q, Integer::sum);
            }
        }
        if (wanted.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Cart is empty");
        }
        if (wanted.size() > MAX_LINES) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "At most " + MAX_LINES + " products per checkout");
        }
        Map<Long, List<NewLine>> bySeller = new TreeMap<>();
        for (Map.Entry<Long, Integer> e : new TreeMap<>(wanted).entrySet()) {
            Product product = purchasable(buyerId, e.getKey());
            int qty = e.getValue();
            requireQuantity(qty);
            var inventory = orders.fulfilmentInventory(product.id(), qty)
                    .orElseThrow(() -> directOrders.outOfStock(buyerId, product.id(), DirectOrderService.MSG_OUT_OF_STOCK + ": " + product.name()));
            bySeller.computeIfAbsent(inventory.sellerId(), k -> new ArrayList<>()).add(new NewLine(product, qty, inventory.inventoryId()));
        }
        List<Draft> drafts = new ArrayList<>();
        for (Map.Entry<Long, List<NewLine>> e : bySeller.entrySet()) {
            List<NewLine> lines = e.getValue();
            BigDecimal subtotal = lines.stream().map(NewLine::subtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal shipping = ghn.quoteFee(lines.stream().map(l -> new GhnService.Line(l.product().id(), l.product().name(),
                    l.product().price(), l.quantity(), l.inventoryId())).toList(), address);
            drafts.add(new Draft(e.getKey(), lines, subtotal, shipping));
        }
        return drafts;
    }

    /** POST /api/v1/direct-cart/quote: báo giá từng đơn theo Seller; total gồm nợ cũ. Dùng total làm expected_total khi đặt. */
    @Transactional
    public Map<String, Object> quote(long buyerId, List<Line> lines, Address address) {
        requireBuyer(buyerId);
        Address a = address.normalized();
        List<Draft> drafts = drafts(buyerId, lines, a);
        BigDecimal debt = orders.openDebt(buyerId);
        List<Map<String, Object>> out = new ArrayList<>();
        BigDecimal total = debt;
        for (Draft d : drafts) {
            out.add(draftView(d));
            total = total.add(d.subtotal()).add(d.shipping());
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("orders", out);
        m.put("order_count", drafts.size());
        m.put("outstanding_debt", debt);
        m.put("total_amount", total);
        return m;
    }

    private static Map<String, Object> draftView(Draft d) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("seller_id", PublicId.format(PublicId.USER, d.sellerId()));
        m.put("items", d.lines().stream().map(l -> Map.<String, Object>of("product_id", PublicId.format(PublicId.PRODUCT, l.product().id()),
                "product_name", l.product().name(), "unit_price", l.product().price(), "quantity", l.quantity(), "line_total", l.subtotal())).toList());
        m.put("subtotal", d.subtotal());
        m.put("shipping_fee", d.shipping());
        m.put("total", d.subtotal().add(d.shipping()));
        return m;
    }

    /**
     * POST /api/v1/direct-cart/checkout. Idempotency-Key bắt buộc (gửi lại cùng key trả đúng nhóm đã tạo). Tách đơn theo Seller,
     * giữ hàng, bỏ các sản phẩm đã đặt khỏi giỏ.
     */
    @Transactional
    public Map<String, Object> checkout(long buyerId, UUID key, List<Line> lines, Address address, String paymentMethod,
                                        BigDecimal expectedTotal, String ip) {
        if (key == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Idempotency-Key is required");
        }
        requireBuyer(buyerId);
        Long existing = jdbc.queryForList("select group_id from commerce.checkout_group where buyer_id = ? and idempotency_key = ?",
                Long.class, buyerId, key).stream().findFirst().orElse(null);
        if (existing != null) {
            return groupView(buyerId, existing);
        }
        String method = paymentMethod == null ? "" : paymentMethod.trim().toUpperCase(Locale.ROOT);
        if (!DirectOrderService.METHOD_VNPAY.equals(method) && !DirectOrderService.METHOD_COD.equals(method)
                && !DirectOrderService.METHOD_WALLET.equals(method)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "payment_method must be VNPAY, COD or WALLET");
        }
        boolean vnpayGroup = DirectOrderService.METHOD_VNPAY.equals(method);
        boolean walletGroup = DirectOrderService.METHOD_WALLET.equals(method);
        if (vnpayGroup && !vnpay.enabled()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "VNPay is not configured");
        }
        if (expectedTotal == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "expected_total is required");
        }
        Address a = address.normalized();
        // Báo GHN và so tổng tiền trước, rồi mới giữ hàng (không giữ khoá tồn kho trong lúc chờ mạng)
        List<Draft> drafts = drafts(buyerId, lines, a);
        BigDecimal debt = orders.openDebt(buyerId);
        BigDecimal total = drafts.stream().map(d -> d.subtotal().add(d.shipping())).reduce(debt, BigDecimal::add);
        if (total.compareTo(expectedTotal) != 0) {
            throw new ApiException(HttpStatus.CONFLICT, DirectOrderService.MSG_TOTAL_CHANGED);
        }
        if (walletGroup && orders.walletBalance(buyerId).compareTo(total) < 0) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "Insufficient wallet balance"); // báo sớm, chưa giữ hàng
        }
        drafts.stream().flatMap(d -> d.lines().stream())
                .sorted(java.util.Comparator.comparingLong((NewLine l) -> l.product().id()))
                .forEach(l -> orders.reserve(l.product().id(), l.quantity(), l.inventoryId())
                        .orElseThrow(() -> directOrders.outOfStock(buyerId, l.product().id(),
                                DirectOrderService.MSG_OUT_OF_STOCK + ": " + l.product().name())));
        OffsetDateTime holdUntil = vnpayGroup ? now().plusMinutes(holdMinutes) : null;
        long groupId = jdbc.queryForObject("""
                insert into commerce.checkout_group (buyer_id, idempotency_key, payment_method, total_amount, payment_deadline, status)
                values (?, ?, ?, ?, ?, ?) returning group_id""", Long.class, buyerId, key, method, total, holdUntil,
                vnpayGroup ? "PAYMENT_PENDING" : walletGroup ? "PAID" : "PLACED");
        boolean first = true;
        for (Draft d : drafts) {
            long orderId = orders.createCartOrder(buyerId, d.sellerId(), d.lines(), a, d.shipping(), directOrders.platformFee(d.subtotal()),
                    walletGroup ? DirectOrderRepository.PROVIDER_WALLET : method,
                    vnpayGroup ? DirectOrderRepository.STATUS_PAYMENT_PENDING : DirectOrderRepository.STATUS_PENDING_CONFIRMATION,
                    vnpayGroup ? "PENDING" : walletGroup ? "PAID" : "UNPAID", holdUntil, groupId);
            BigDecimal orderTotal = d.subtotal().add(d.shipping());
            if (first && debt.signum() > 0) {
                orders.attachDebt(orderId, debt);
                orderTotal = orderTotal.add(debt);
            }
            first = false;
            if (walletGroup) {
                directOrders.payWithWallet(buyerId, orderId, orderTotal); // trừ ví theo từng đơn, hoàn cũng theo từng đơn
            } else {
                orders.payment(orderId, method, orderTotal, vnpayGroup ? "PENDING" : "UNPAID");
            }
        }
        for (Draft d : drafts) {
            for (NewLine l : d.lines()) {
                jdbc.update("delete from commerce.direct_cart_item where user_id = ? and product_id = ?", buyerId, l.product().id());
            }
        }
        if (vnpayGroup) {
            openAttempt(groupId, buyerId, total, holdUntil, ip);
        }
        return groupView(buyerId, groupId);
    }

    /** POST /api/v1/direct-cart/checkouts/{groupId}/vnpay-payment: thanh toán lại trong hạn gốc (không gia hạn). */
    @Transactional
    public Map<String, Object> retryPayment(long buyerId, String groupPublicId, String ip) {
        requireBuyer(buyerId);
        Map<String, Object> g = lockGroup(parseGroup(groupPublicId));
        if (((Number) g.get("buyer_id")).longValue() != buyerId) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Checkout not found");
        }
        long groupId = ((Number) g.get("group_id")).longValue();
        if ("EXPIRED".equals(g.get("status"))) {
            throw new ApiException(HttpStatus.GONE, DirectOrderService.MSG_HOLD_EXPIRED);
        }
        if (!"PAYMENT_PENDING".equals(g.get("status"))) {
            throw new ApiException(HttpStatus.CONFLICT, "This checkout is not waiting for VNPay payment");
        }
        OffsetDateTime deadline = (OffsetDateTime) g.get("payment_deadline");
        if (!deadline.isAfter(now())) {
            throw new ApiException(HttpStatus.GONE, DirectOrderService.MSG_HOLD_EXPIRED);
        }
        if (!vnpay.enabled()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "VNPay is not configured");
        }
        jdbc.update("update commerce.group_payment_attempt set state = 'SUPERSEDED' where group_id = ? and state = 'PENDING'", groupId);
        openAttempt(groupId, buyerId, (BigDecimal) g.get("total_amount"), deadline, ip);
        return groupView(buyerId, groupId);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> group(long buyerId, String groupPublicId) {
        long id = parseGroup(groupPublicId);
        Long owner = jdbc.queryForList("select buyer_id from commerce.checkout_group where group_id = ?", Long.class, id).stream().findFirst().orElse(null);
        if (owner == null || owner != buyerId) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Checkout not found");
        }
        return groupView(buyerId, id);
    }

    private void openAttempt(long groupId, long buyerId, BigDecimal total, OffsetDateTime holdUntil, String ip) {
        String reference = GROUP_PREFIX + UUID.randomUUID().toString().replace("-", "").substring(0, 30);
        String url = vnpay.paymentUrl(reference, total, holdUntil, ip == null || ip.isBlank() ? "127.0.0.1" : ip);
        jdbc.update("insert into commerce.group_payment_attempt (reference, group_id, user_id, amount, payment_url) values (?, ?, ?, ?, ?)",
                reference, groupId, buyerId, total, url);
    }

    private Map<String, Object> groupView(long buyerId, long groupId) {
        Map<String, Object> g = jdbc.queryForMap("select * from commerce.checkout_group where group_id = ?", groupId);
        if (g.get("payment_deadline") instanceof java.sql.Timestamp ts) {
            g.put("payment_deadline", ts.toInstant().atOffset(ZoneOffset.UTC));
        }
        List<Long> ids = jdbc.queryForList("select order_id from commerce.orders where checkout_group_id = ? order by order_id", Long.class, groupId);
        boolean waiting = "PAYMENT_PENDING".equals(g.get("status"));
        String url = !waiting ? null : jdbc.queryForList("""
                select payment_url from commerce.group_payment_attempt where group_id = ? and state = 'PENDING'
                order by created_at desc, reference desc limit 1""", String.class, groupId).stream().findFirst().orElse(null);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("checkout_id", PublicId.format(GROUP_ID_PREFIX, groupId));
        m.put("payment_method", g.get("payment_method"));
        m.put("status", g.get("status"));
        m.put("total_amount", g.get("total_amount"));
        m.put("payment_url", url);
        m.put("hold_expires_at", waiting ? g.get("payment_deadline") : null);
        m.put("orders", ids.stream().map(id -> orderViews.buyerOrder(buyerId, PublicId.format("ORD", id))).toList());
        return m;
    }

    // ================================================================== IPN VNPAY

    @Transactional
    public Map<String, String> ipn(Map<String, String> fields) {
        if (!vnpay.verify(fields)) {
            return ack("97", "Invalid signature");
        }
        return settleVerified(fields);
    }

    /** Ghi nhận kết quả VNPAY của nhóm đúng một lần: khoá nhóm rồi đọc lại attempt dưới khoá. Thành công: mọi đơn PAID, chờ Seller. */
    Map<String, String> settleVerified(Map<String, String> fields) {
        String reference = fields.getOrDefault("vnp_TxnRef", "");
        List<Map<String, Object>> found = jdbc.queryForList("select group_id from commerce.group_payment_attempt where reference = ?", reference);
        if (found.isEmpty()) {
            return ack("01", "Order not found");
        }
        long groupId = ((Number) found.get(0).get("group_id")).longValue();
        Map<String, Object> g = lockGroup(groupId);
        Map<String, Object> attempt = jdbc.queryForMap("select * from commerce.group_payment_attempt where reference = ?", reference);
        try {
            if (new BigDecimal(fields.getOrDefault("vnp_Amount", "-1")).compareTo(((BigDecimal) attempt.get("amount")).movePointRight(2)) != 0) {
                return ack("04", "Invalid amount");
            }
        } catch (NumberFormatException e) {
            return ack("04", "Invalid amount");
        }
        String state = (String) attempt.get("state");
        if (List.of("SUCCESS", "LATE_SUCCESS").contains(state)) {
            return ack("02", "Order already confirmed");
        }
        String code = fields.getOrDefault("vnp_ResponseCode", "");
        String txnState = fields.getOrDefault("vnp_TransactionStatus", "");
        boolean success = "00".equals(code) && "00".equals(txnState);
        if (!success && !"02".equals(txnState)) {
            return ack("99", "Awaiting final payment status");
        }
        String transaction = fields.getOrDefault("vnp_TransactionNo", "");
        if (success && (transaction.isBlank() || "0".equals(transaction))) {
            return ack("99", "Missing transaction reference");
        }
        List<Long> orderIds = jdbc.queryForList("select order_id from commerce.orders where checkout_group_id = ? order by order_id for update",
                Long.class, groupId);
        if (!success) {
            if (!List.of("PENDING", "SUPERSEDED").contains(state)) {
                return ack("02", "Order already confirmed");
            }
            finish(reference, "FAILED", null, code);
            for (Long id : orderIds) {
                orders.paymentTransaction(orders.paymentOf(id), reference, "VNPAY_IPN", code, "FAILED");
            }
            return ack("00", "Confirm success");
        }
        if (!"PAYMENT_PENDING".equals(g.get("status"))) {
            finish(reference, "LATE_SUCCESS", transaction, code);
            // Nhóm đã trả bằng link khác hoặc đã hết hạn: khoản này không dùng cho đơn nào, hoàn ngay vào ví người mua
            lateRefund.refund(((Number) g.get("buyer_id")).longValue(), (BigDecimal) attempt.get("amount"), null,
                    orderIds.isEmpty() ? null : orderIds.get(0), reference);
            for (Long id : orderIds) {
                orders.paymentTransaction(orders.paymentOf(id), transaction, "VNPAY_IPN_LATE", code, "LATE_SUCCESS");
            }
            log.warn("VNPay success for checkout group {} arrived in status {} (reference {}); refunded to wallet", groupId, g.get("status"), reference);
            return ack("02", "Order already confirmed");
        }
        finish(reference, "SUCCESS", transaction, code);
        jdbc.update("""
                update commerce.group_payment_attempt set state = 'EXPIRED', finished_at = now()
                where group_id = ? and state in ('PENDING', 'SUPERSEDED')""", groupId);
        jdbc.update("update commerce.checkout_group set status = 'PAID' where group_id = ?", groupId);
        for (Long id : orderIds) {
            long payment = orders.paymentOf(id);
            orders.setPayment(payment, "SUCCESS", true);
            orders.paymentTransaction(payment, transaction, "VNPAY_IPN", code, "SUCCESS");
            orders.setStatus(id, DirectOrderRepository.STATUS_PENDING_CONFIRMATION, "PAID");
            orders.settleDebts(id);
            orders.history(id, DirectOrderRepository.STATUS_PENDING_CONFIRMATION, "SYSTEM", null, "VNPay payment confirmed (checkout group)");
        }
        return ack("00", "Confirm success");
    }

    private void finish(String reference, String state, String transaction, String code) {
        jdbc.update("""
                update commerce.group_payment_attempt set state = ?, gateway_transaction = ?, response_code = ?, finished_at = now()
                where reference = ?""", state, transaction, code, reference);
    }

    // ================================================================== hết hạn giữ hàng

    public List<Long> dueGroups(int limit) {
        return jdbc.queryForList("""
                select group_id from commerce.checkout_group where status = 'PAYMENT_PENDING' and payment_deadline <= ?
                order by payment_deadline, group_id limit ?""", Long.class, now(), limit);
    }

    /**
     * Nhóm VNPAY hết hạn chưa thanh toán: hỏi VNPAY các attempt chưa rõ (RES-06); chưa rõ thì chờ tối đa expiry-grace-minutes;
     * rồi trả hàng của mọi đơn về kho, các đơn EXPIRED.
     */
    @Transactional
    public boolean expireGroup(long groupId) {
        Map<String, Object> g = lockGroup(groupId);
        OffsetDateTime deadline = (OffsetDateTime) g.get("payment_deadline");
        if (!"PAYMENT_PENDING".equals(g.get("status")) || deadline == null || deadline.isAfter(now())) {
            return false;
        }
        if (vnpay.enabled()) {
            boolean unknown = false;
            for (Map<String, Object> attempt : jdbc.queryForList("""
                    select reference, payment_url from commerce.group_payment_attempt
                    where group_id = ? and state in ('PENDING', 'SUPERSEDED') order by created_at""", groupId)) {
                Map<String, String> result = vnpay.query((String) attempt.get("reference"), (String) attempt.get("payment_url"));
                if (result.isEmpty()) {
                    unknown = true;
                    continue;
                }
                if (!List.of("00", "02").contains(settleVerified(result).get("RspCode"))) {
                    unknown = true;
                }
                if (!"PAYMENT_PENDING".equals(lockGroup(groupId).get("status"))) {
                    return false;
                }
            }
            if (unknown && deadline.plusMinutes(expiryGraceMinutes).isAfter(now())) {
                return false;
            }
        }
        for (Long id : jdbc.queryForList("select order_id from commerce.orders where checkout_group_id = ? order by order_id for update",
                Long.class, groupId)) {
            orders.release(id);
            orders.setPayment(orders.paymentOf(id), "FAILED", false);
            orders.setStatus(id, DirectOrderRepository.STATUS_EXPIRED, "UNPAID");
            orders.history(id, DirectOrderRepository.STATUS_EXPIRED, "SYSTEM", null, "Payment reservation expired (checkout group)");
        }
        jdbc.update("""
                update commerce.group_payment_attempt set state = 'EXPIRED', finished_at = now()
                where group_id = ? and state in ('PENDING', 'SUPERSEDED')""", groupId);
        jdbc.update("update commerce.checkout_group set status = 'EXPIRED' where group_id = ?", groupId);
        return true;
    }

    /**
     * Buyer huỷ nhóm VNPAY đang chờ thanh toán (gọi từ DirectOrderService.cancelPendingPayment): hỏi VNPAY các lần trả chưa rõ,
     * đã trả thì 409; còn lại trả hàng mọi đơn về kho, các đơn CANCELLED, nhóm EXPIRED (không còn link thanh toán).
     */
    @Transactional
    public Map<String, Object> cancelPendingGroup(long buyerId, long groupId) {
        Map<String, Object> g = lockGroup(groupId);
        if (((Number) g.get("buyer_id")).longValue() != buyerId) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Checkout not found");
        }
        if (!"PAYMENT_PENDING".equals(g.get("status"))) {
            throw new ApiException(HttpStatus.CONFLICT, "This checkout is not waiting for VNPay payment");
        }
        if (vnpay.enabled()) {
            for (Map<String, Object> attempt : jdbc.queryForList("""
                    select reference, payment_url from commerce.group_payment_attempt
                    where group_id = ? and state in ('PENDING', 'SUPERSEDED') order by created_at""", groupId)) {
                Map<String, String> result = vnpay.query((String) attempt.get("reference"), (String) attempt.get("payment_url"));
                if (!result.isEmpty()) {
                    settleVerified(result);
                }
            }
            if (!"PAYMENT_PENDING".equals(lockGroup(groupId).get("status"))) {
                throw new ApiException(HttpStatus.CONFLICT, "This order has already been paid");
            }
        }
        List<String> cancelled = new ArrayList<>();
        for (Long id : jdbc.queryForList("select order_id from commerce.orders where checkout_group_id = ? order by order_id for update",
                Long.class, groupId)) {
            orders.release(id);
            orders.setPayment(orders.paymentOf(id), "CANCELLED", false);
            orders.cancelPending(id, "Buyer cancelled the pending VNPay payment (checkout group)");
            orders.history(id, DirectOrderRepository.STATUS_CANCELLED, "BUYER", buyerId, "Buyer cancelled the pending VNPay payment (checkout group)");
            cancelled.add(PublicId.format("ORD", id));
        }
        jdbc.update("""
                update commerce.group_payment_attempt set state = 'EXPIRED', finished_at = now()
                where group_id = ? and state in ('PENDING', 'SUPERSEDED')""", groupId);
        jdbc.update("update commerce.checkout_group set status = 'EXPIRED' where group_id = ?", groupId);
        return Map.of("checkout_id", PublicId.format(GROUP_ID_PREFIX, groupId), "orders", cancelled, "status", DirectOrderRepository.STATUS_CANCELLED);
    }

    // ================================================================== kiểm tra

    private Map<String, Object> lockGroup(long groupId) {
        List<Map<String, Object>> rows = jdbc.queryForList("select * from commerce.checkout_group where group_id = ? for update", groupId);
        if (rows.isEmpty()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Checkout not found");
        }
        Map<String, Object> g = rows.get(0);
        Object deadline = g.get("payment_deadline");
        if (deadline instanceof java.sql.Timestamp ts) {
            g.put("payment_deadline", ts.toInstant().atOffset(ZoneOffset.UTC));
        }
        return g;
    }

    private void requireBuyer(long buyerId) {
        var state = orders.lockBuyer(buyerId).orElseThrow(() -> ApiException.unauthorized("User no longer exists"));
        if (!state.buyer() || !state.verified() || state.locked()) {
            throw new ApiException(HttpStatus.FORBIDDEN, DirectOrderService.MSG_NOT_BUYER);
        }
    }

    private Product purchasable(long buyerId, long productId) {
        Product product = orders.product(productId).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Product not found"));
        if (!"APPROVED".equals(product.reviewStatus()) || !DirectOrderRepository.SOURCE.equals(product.salesChannel())
                || !"ACTIVE".equals(product.status()) || product.price() == null || product.price().signum() <= 0) {
            throw new ApiException(HttpStatus.CONFLICT, DirectOrderService.MSG_NOT_FOR_SALE + ": " + product.name());
        }
        if (orders.ownsProduct(buyerId, productId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, DirectOrderService.MSG_OWN_PRODUCT);
        }
        if (!Boolean.TRUE.equals(jdbc.queryForObject("select " + MEASURED + " from catalog.product p where p.product_id = ?", Boolean.class, productId))) {
            throw new ApiException(HttpStatus.CONFLICT, DirectOrderService.MSG_NO_PARCEL_DATA);
        }
        return product;
    }

    /** Đủ số đo đóng gói hợp lệ (cùng ngưỡng PackedMeasurements: 1–50.000 g, mỗi chiều 1–200 cm). Alias p = catalog.product. */
    static final String MEASURED = """
            (p.shipping_weight_grams between 1 and 50000 and p.shipping_length_cm between 1 and 200
             and p.shipping_width_cm between 1 and 200 and p.shipping_height_cm between 1 and 200)""";

    private static void requireQuantity(int qty) {
        if (qty < 1 || qty > MAX_QUANTITY) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "quantity must be between 1 and " + MAX_QUANTITY);
        }
    }

    private static long parseProduct(String publicId) {
        Long id = publicId == null ? null : PublicId.parse(PublicId.PRODUCT, publicId.trim());
        if (id == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Product not found");
        }
        return id;
    }

    private static long parseGroup(String publicId) {
        Long id = publicId == null ? null : PublicId.parse(GROUP_ID_PREFIX, publicId.trim());
        if (id == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Checkout not found");
        }
        return id;
    }

    private static Map<String, String> ack(String code, String message) {
        return Map.of("RspCode", code, "Message", message);
    }

    private static OffsetDateTime now() {
        return OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }
}
