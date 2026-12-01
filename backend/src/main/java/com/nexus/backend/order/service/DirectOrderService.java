package com.nexus.backend.order.service;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.exception.CodedApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.order.dto.request.DirectOrderQuoteRequest;
import com.nexus.backend.order.dto.request.DirectOrderRequest;
import com.nexus.backend.order.dto.response.DirectOrderPlacedResponse;
import com.nexus.backend.order.dto.response.DirectOrderQuoteResponse;
import com.nexus.backend.order.repository.DirectOrderRepository;
import com.nexus.backend.order.repository.DirectOrderRepository.Attempt;
import com.nexus.backend.order.repository.DirectOrderRepository.OrderRow;
import com.nexus.backend.order.repository.DirectOrderRepository.Product;
import com.nexus.backend.payment.dto.CheckoutModels.Address;
import com.nexus.backend.payment.service.GhnService;
import com.nexus.backend.payment.service.VnpayGateway;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Đặt mua sản phẩm bán giá cố định (DIRECT_SALE) bằng VNPAY hoặc COD. Luồng riêng, không đi qua giỏ hàng/checkout
 * của lô đấu giá. Chỉ đơn một sản phẩm, một Seller, không voucher (OPEN-04); trường hợp khác chặn và hỏi BA.
 * <ul>
 *   <li>VNPAY: giữ hàng {@code hold-minutes} (mặc định 15) từ lúc tạo đơn (RES-01); thanh toán lại mở attempt mới nhưng
 *       không đổi hạn gốc (RES-04); IPN lặp chỉ ghi nhận một lần (PAY-04, RES-08); hết hạn chưa trả tiền thì kiểm tra
 *       attempt chưa rõ rồi mới trả hàng về kho (RES-06).</li>
 *   <li>COD: đơn vào chờ Seller xác nhận ngay, payment_status UNPAID đến khi thu và đối soát (sprint 6).</li>
 *   <li>Phí sàn = rate x tiền hàng (làm tròn tới đồng) + fixed mỗi đơn, KHÔNG tính trên phí ship, lưu ở orders.platform_fee.
 *       Phí tính cho Seller nên không cộng vào tổng Buyer trả.</li>
 * </ul>
 */
@Slf4j
@Service
public class DirectOrderService {

    public static final String METHOD_VNPAY = "VNPAY";
    public static final String METHOD_COD = "COD";
    /** Ví Luna Cyana: trừ số dư ngay khi đặt, đơn chờ Seller xác nhận như VNPAY đã thanh toán (v0.8.2) */
    public static final String METHOD_WALLET = "WALLET";
    /** 409 khi hết hàng vì chính Buyer đang có đơn VNPAY chờ thanh toán giữ sản phẩm (details: order_id, checkout_id, hold_expires_at) */
    public static final String CODE_PENDING_HOLD = "PENDING_VNPAY_HOLD";
    public static final String MSG_PENDING_HOLD = "You already have a VNPay order waiting for payment that holds this product";
    /** Tiền tố mã giao dịch VNPAY của đơn bán trực tiếp (chữ hoa, không trùng mã checkout hex thường và mã nạp ví 'T'). */
    public static final String REFERENCE_PREFIX = "DS";

    public static final String MSG_NOT_FOR_SALE = "This product is not available for direct purchase";
    public static final String MSG_OUT_OF_STOCK = "Not enough stock for this product";
    /** Sản phẩm thiếu số đo đóng gói (khối lượng, dài, rộng, cao): chưa tính được phí GHN nên chưa mua được */
    public static final String MSG_NO_PARCEL_DATA = "This product has no packed parcel measurements yet";
    public static final String MSG_OWN_PRODUCT = "Seller cannot buy own product";
    public static final String MSG_TOTAL_CHANGED = "The total changed. Review your order before placing it";
    public static final String MSG_HOLD_EXPIRED = "The reservation for this order has expired";
    public static final String MSG_NOT_BUYER = "Only verified buyer accounts can place orders";

    private static final String ORDER_PREFIX = "ORD";

    private final DirectOrderRepository repository;
    private final OrderService orders;
    private final GhnService ghn;
    private final VnpayGateway vnpay;
    private final long holdMinutes;
    private final long expiryGraceMinutes;
    private final BigDecimal feeRate;
    private final BigDecimal feeFixed;
    /** Giỏ nhiều người bán (phụ thuộc ngược DirectOrderService nên lấy lười để tránh vòng tròn) */
    @org.springframework.beans.factory.annotation.Autowired
    private org.springframework.beans.factory.ObjectProvider<DirectCartService> cartProvider;

    @org.springframework.beans.factory.annotation.Autowired
    private LatePaymentRefund lateRefund;

    public DirectOrderService(DirectOrderRepository repository, OrderService orders, GhnService ghn, VnpayGateway vnpay,
                              @Value("${app.order.direct-sale.hold-minutes:15}") long holdMinutes,
                              @Value("${app.order.direct-sale.expiry-grace-minutes:10}") long expiryGraceMinutes,
                              @Value("${app.order.direct-sale.platform-fee-rate:0.06}") BigDecimal feeRate,
                              @Value("${app.order.direct-sale.platform-fee-fixed:3000}") BigDecimal feeFixed) {
        if (holdMinutes < 1 || expiryGraceMinutes < 0 || feeRate.signum() < 0 || feeFixed.signum() < 0) {
            throw new IllegalArgumentException("Invalid direct-sale order configuration");
        }
        this.repository = repository;
        this.orders = orders;
        this.ghn = ghn;
        this.vnpay = vnpay;
        this.holdMinutes = holdMinutes;
        this.expiryGraceMinutes = expiryGraceMinutes;
        this.feeRate = feeRate;
        this.feeFixed = feeFixed;
    }

    /** Phí sàn của đơn: rate x tiền hàng, làm tròn tới đồng, cộng phí cố định mỗi đơn. Không gồm phí ship (AC-05). */
    public BigDecimal platformFee(BigDecimal subtotal) {
        return subtotal.multiply(feeRate).setScale(0, RoundingMode.HALF_UP).add(feeFixed).setScale(2, RoundingMode.UNNECESSARY);
    }

    // ------------------------------------------------------------------ báo giá

    // Không readOnly: requireBuyer khoá dòng user (FOR NO KEY UPDATE), PostgreSQL không cho khoá trong giao dịch chỉ đọc
    @Transactional
    public DirectOrderQuoteResponse quote(long buyerId, DirectOrderQuoteRequest request) {
        requireBuyer(buyerId);
        Product product = purchasable(buyerId, parseProduct(request.productId()));
        int quantity = request.quantity();
        long available = repository.available(product.id());
        if (available < quantity) {
            throw outOfStock(buyerId, product.id(), MSG_OUT_OF_STOCK);
        }
        var inventory = repository.fulfilmentInventory(product.id(), quantity)
                .orElseThrow(() -> outOfStock(buyerId, product.id(), MSG_OUT_OF_STOCK));
        BigDecimal subtotal = product.price().multiply(BigDecimal.valueOf(quantity));
        BigDecimal shipping = ghn.quoteFee(product.id(), product.name(), product.price(), quantity, request.address().normalized(), inventory.inventoryId());
        BigDecimal debt = repository.openDebt(buyerId);
        return new DirectOrderQuoteResponse(PublicId.format(PublicId.PRODUCT, product.id()), quantity, product.price(),
                subtotal, shipping, subtotal.add(shipping).add(debt), available, debt);
    }

    // ------------------------------------------------------------------ đặt mua

    /**
     * POST /api/v1/orders. Gửi lại cùng Idempotency-Key trả đúng đơn đã tạo (không giữ thêm hàng).
     *
     * @throws ApiException 400 sai phương thức; 403 không phải Buyer hợp lệ / Seller tự mua; 404 không có sản phẩm;
     *                      409 sản phẩm không bán trực tiếp, hết hàng, tổng tiền đã đổi; 503 VNPAY/GHN chưa cấu hình
     */
    @Transactional
    public DirectOrderPlacedResponse place(long buyerId, UUID key, DirectOrderRequest request, String ip) {
        if (key == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Idempotency-Key is required");
        }
        requireBuyer(buyerId); // khoá dòng Buyer: các lần gửi lại cùng key chạy lần lượt
        var existing = repository.orderByKey(buyerId, key);
        if (existing.isPresent()) {
            return placed(buyerId, existing.get());
        }
        String method = request.paymentMethod().trim().toUpperCase(Locale.ROOT);
        if (!METHOD_VNPAY.equals(method) && !METHOD_COD.equals(method) && !METHOD_WALLET.equals(method)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "payment_method must be VNPAY, COD or WALLET");
        }
        boolean vnpayOrder = METHOD_VNPAY.equals(method);
        boolean walletOrder = METHOD_WALLET.equals(method);
        if (vnpayOrder && !vnpay.enabled()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "VNPay is not configured");
        }
        Product product = purchasable(buyerId, parseProduct(request.productId()));
        int quantity = request.quantity();
        var inventory = repository.fulfilmentInventory(product.id(), quantity)
                .orElseThrow(() -> outOfStock(buyerId, product.id(), MSG_OUT_OF_STOCK));
        Address address = request.address().normalized();
        BigDecimal subtotal = product.price().multiply(BigDecimal.valueOf(quantity));
        // Gọi GHN trước khi giữ hàng để không giữ khoá dòng tồn kho trong lúc chờ mạng
        BigDecimal shipping = ghn.quoteFee(product.id(), product.name(), product.price(), quantity, address, inventory.inventoryId());
        BigDecimal debt = repository.openDebt(buyerId);
        BigDecimal total = subtotal.add(shipping).add(debt);
        if (total.compareTo(request.expectedTotal()) != 0) {
            throw new ApiException(HttpStatus.CONFLICT, MSG_TOTAL_CHANGED);
        }
        if (walletOrder && repository.walletBalance(buyerId).compareTo(total) < 0) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "Insufficient wallet balance"); // báo sớm, chưa giữ hàng
        }

        // Kiểm tồn và giữ hàng trong cùng một câu lệnh (AC-02)
        var reserved = repository.reserve(product.id(), quantity, inventory.inventoryId())
                .orElseThrow(() -> outOfStock(buyerId, product.id(), MSG_OUT_OF_STOCK));

        OffsetDateTime now = now();
        OffsetDateTime holdUntil = vnpayOrder ? now.plusMinutes(holdMinutes) : null;
        long orderId = repository.createOrder(new DirectOrderRepository.NewOrder(buyerId, reserved.sellerId(),
                reserved.inventoryId(), product, quantity, address, shipping, platformFee(subtotal),
                walletOrder ? DirectOrderRepository.PROVIDER_WALLET : method,
                vnpayOrder ? DirectOrderRepository.STATUS_PAYMENT_PENDING : DirectOrderRepository.STATUS_PENDING_CONFIRMATION,
                vnpayOrder ? "PENDING" : walletOrder ? "PAID" : "UNPAID", holdUntil, key));
        if (debt.signum() > 0) {
            repository.attachDebt(orderId, debt);
        }
        if (vnpayOrder) {
            long paymentId = repository.payment(orderId, METHOD_VNPAY, total, "PENDING");
            openAttempt(orderId, paymentId, buyerId, total, holdUntil, ip);
        } else if (walletOrder) {
            payWithWallet(buyerId, orderId, total);
        } else {
            // COD: Payment chưa thu cho tới khi GHN thu tiền và Finance đối soát (sprint 6)
            repository.payment(orderId, METHOD_COD, total, "UNPAID");
        }
        return placed(buyerId, orderId);
    }

    /**
     * POST /api/v1/orders/{orderId}/vnpay-payment: thanh toán lại trong hạn giữ hàng. Mở attempt mới, hạn VNPAY và hạn
     * giữ hàng vẫn là hạn gốc (RES-04). Link cũ bị thay thế nhưng nếu Buyer đã trả bằng link cũ thì IPN vẫn được nhận.
     *
     * @throws ApiException 404 không phải đơn của mình; 409 đơn không chờ thanh toán VNPAY; 410 hết hạn giữ hàng
     */
    @Transactional
    public DirectOrderPlacedResponse retryPayment(long buyerId, String orderPublicId, String ip) {
        requireBuyer(buyerId);
        Long orderId = PublicId.parse(ORDER_PREFIX, orderPublicId);
        OrderRow order = orderId == null ? null : repository.lockOrder(orderId).orElse(null);
        if (order == null || order.buyerId() != buyerId || !DirectOrderRepository.SOURCE.equals(order.sourceType())) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Order not found");
        }
        if (repository.inCheckoutGroup(order.id())) {
            // Đơn đặt từ giỏ: VNPAY trả theo cả nhóm, nên thanh toán lại cũng mở lại link cho cả nhóm
            DirectCartService cart = cartProvider.getIfAvailable();
            if (cart == null) {
                throw new ApiException(HttpStatus.CONFLICT, "This order was placed from the cart; retry payment for the whole checkout");
            }
            Map<String, Object> group = cart.retryPayment(buyerId,
                    PublicId.format(DirectCartService.GROUP_ID_PREFIX, repository.checkoutGroupOf(order.id())), ip);
            return new DirectOrderPlacedResponse(orders.buyerOrder(buyerId, PublicId.format(ORDER_PREFIX, order.id())),
                    (String) group.get("payment_url"), (OffsetDateTime) group.get("hold_expires_at"));
        }
        if (!METHOD_VNPAY.equals(order.paymentMethod())
                || !DirectOrderRepository.STATUS_PAYMENT_PENDING.equals(order.orderStatus())) {
            if (DirectOrderRepository.STATUS_EXPIRED.equals(order.orderStatus())) {
                throw new ApiException(HttpStatus.GONE, MSG_HOLD_EXPIRED);
            }
            throw new ApiException(HttpStatus.CONFLICT, "This order is not waiting for VNPay payment");
        }
        if (!order.paymentDeadline().isAfter(now())) {
            throw new ApiException(HttpStatus.GONE, MSG_HOLD_EXPIRED);
        }
        if (!vnpay.enabled()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "VNPay is not configured");
        }
        repository.supersedeOpenAttempts(order.id());
        openAttempt(order.id(), repository.paymentOf(order.id()), buyerId, order.total(), order.paymentDeadline(), ip);
        return placed(buyerId, order.id());
    }

    /** Trả đơn bằng Ví Luna Cyana: Payment SUCCESS, trừ ví (khoá dòng ví), nợ cũ cộng vào đơn coi như đã thu */
    void payWithWallet(long buyerId, long orderId, BigDecimal amount) {
        long paymentId = repository.payment(orderId, DirectOrderRepository.PROVIDER_WALLET, amount, "SUCCESS");
        repository.setPayment(paymentId, "SUCCESS", true);
        repository.chargeWallet(buyerId, paymentId, amount);
        repository.paymentTransaction(paymentId, "wallet:" + paymentId, "WALLET_PAYMENT", "00", "SUCCESS");
        repository.settleDebts(orderId);
    }

    /**
     * Hết hàng: nếu chính Buyer đang có đơn VNPAY chờ thanh toán giữ sản phẩm này thì trả 409 có mã {@value #CODE_PENDING_HOLD}
     * để giao diện mời tiếp tục thanh toán hoặc huỷ đơn chờ; còn lại là lỗi hết hàng thường.
     */
    public ApiException outOfStock(long buyerId, long productId, String message) {
        var hold = repository.pendingHold(buyerId, productId);
        if (hold.isPresent()) {
            return new CodedApiException(HttpStatus.CONFLICT, CODE_PENDING_HOLD, MSG_PENDING_HOLD, pendingDetails(hold.get()));
        }
        return new ApiException(HttpStatus.CONFLICT, message);
    }

    private static Map<String, Object> pendingDetails(DirectOrderRepository.PendingHold h) {
        var d = new java.util.LinkedHashMap<String, Object>();
        d.put("order_id", PublicId.format(ORDER_PREFIX, h.orderId()));
        d.put("checkout_id", h.groupId() == null ? null : PublicId.format(DirectCartService.GROUP_ID_PREFIX, h.groupId()));
        d.put("hold_expires_at", h.deadline());
        return d;
    }

    /**
     * POST /api/v1/orders/{orderId}/cancel-pending-payment: Buyer huỷ đơn VNPAY đang chờ thanh toán (vd. muốn đổi sang COD
     * hoặc ví), trả hàng về kho ngay thay vì chờ hết hạn giữ. Đơn đặt từ giỏ thì huỷ cả nhóm (VNPAY trả theo nhóm).
     * Trước khi huỷ hỏi VNPAY các lần thanh toán chưa có kết quả: đã trả thì không huỷ (409).
     */
    @Transactional
    public Map<String, Object> cancelPendingPayment(long buyerId, String orderPublicId) {
        requireBuyer(buyerId);
        Long orderId = PublicId.parse(ORDER_PREFIX, orderPublicId);
        OrderRow order = orderId == null ? null : repository.lockOrder(orderId).orElse(null);
        if (order == null || order.buyerId() != buyerId || !DirectOrderRepository.SOURCE.equals(order.sourceType())) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Order not found");
        }
        if (repository.inCheckoutGroup(order.id())) {
            DirectCartService cart = cartProvider.getIfAvailable();
            if (cart == null) {
                throw new ApiException(HttpStatus.CONFLICT, "This order was placed from the cart; cancel the whole checkout");
            }
            return cart.cancelPendingGroup(buyerId, repository.checkoutGroupOf(order.id()));
        }
        if (!DirectOrderRepository.STATUS_PAYMENT_PENDING.equals(order.orderStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "This order is not waiting for VNPay payment");
        }
        if (vnpay.enabled()) {
            for (Attempt attempt : repository.unresolvedAttempts(order.id())) {
                Map<String, String> result = vnpay.query(attempt.reference(), attempt.paymentUrl());
                if (!result.isEmpty()) {
                    settleVerified(result);
                }
            }
            if (!DirectOrderRepository.STATUS_PAYMENT_PENDING.equals(repository.lockOrder(order.id()).orElseThrow().orderStatus())) {
                throw new ApiException(HttpStatus.CONFLICT, "This order has already been paid");
            }
        }
        repository.release(order.id());
        repository.expireAttempts(order.id());
        repository.setPayment(repository.paymentOf(order.id()), "CANCELLED", false);
        repository.cancelPending(order.id(), "Buyer cancelled the pending VNPay payment");
        repository.history(order.id(), DirectOrderRepository.STATUS_CANCELLED, "BUYER", buyerId, "Buyer cancelled the pending VNPay payment");
        return Map.of("order_id", PublicId.format(ORDER_PREFIX, order.id()), "status", DirectOrderRepository.STATUS_CANCELLED);
    }

    private void openAttempt(long orderId, long paymentId, long buyerId, BigDecimal total, OffsetDateTime holdUntil, String ip) {
        String reference = REFERENCE_PREFIX + UUID.randomUUID().toString().replace("-", "").substring(0, 30);
        String url = vnpay.paymentUrl(reference, total, holdUntil, ip == null || ip.isBlank() ? "127.0.0.1" : ip);
        repository.createAttempt(reference, orderId, paymentId, buyerId, total, url);
    }

    private DirectOrderPlacedResponse placed(long buyerId, long orderId) {
        var response = orders.buyerOrder(buyerId, PublicId.format(ORDER_PREFIX, orderId));
        boolean waiting = DirectOrderRepository.STATUS_PAYMENT_PENDING.equals(response.orderStatus());
        String url = waiting ? repository.latestOpenAttempt(orderId).map(Attempt::paymentUrl).orElse(null) : null;
        return new DirectOrderPlacedResponse(response, url, waiting ? response.paymentDeadline() : null);
    }

    // ------------------------------------------------------------------ IPN VNPAY

    /** IPN có mã tiền tố {@value #REFERENCE_PREFIX}. Xác thực chữ ký rồi ghi nhận đúng một lần. */
    @Transactional
    public Map<String, String> ipn(Map<String, String> fields) {
        if (!vnpay.verify(fields)) {
            return ack("97", "Invalid signature");
        }
        return settleVerified(fields);
    }

    /**
     * Ghi nhận kết quả VNPAY đã xác thực (IPN hoặc QueryDR). Khoá dòng đơn trước, rồi đọc lại attempt dưới khoá,
     * nên callback gửi lặp hay chạy song song với job hết hạn cũng chỉ ghi nhận một lần.
     */
    Map<String, String> settleVerified(Map<String, String> fields) {
        String reference = fields.getOrDefault("vnp_TxnRef", "");
        Attempt found = repository.attempt(reference).orElse(null);
        if (found == null) {
            return ack("01", "Order not found");
        }
        OrderRow order = repository.lockOrder(found.orderId()).orElseThrow();
        Attempt attempt = repository.attempt(reference).orElseThrow();
        try {
            if (new BigDecimal(fields.getOrDefault("vnp_Amount", "-1")).compareTo(attempt.amount().movePointRight(2)) != 0) {
                return ack("04", "Invalid amount");
            }
        } catch (NumberFormatException e) {
            return ack("04", "Invalid amount");
        }
        if (List.of("SUCCESS", "LATE_SUCCESS").contains(attempt.state())) {
            return ack("02", "Order already confirmed");
        }
        String code = fields.getOrDefault("vnp_ResponseCode", "");
        String state = fields.getOrDefault("vnp_TransactionStatus", "");
        boolean success = "00".equals(code) && "00".equals(state);
        if (!success && !"02".equals(state)) {
            return ack("99", "Awaiting final payment status");
        }
        String transaction = fields.getOrDefault("vnp_TransactionNo", "");
        if (success && (transaction.isBlank() || "0".equals(transaction))) {
            return ack("99", "Missing transaction reference");
        }

        if (!success) {
            if (!List.of("PENDING", "SUPERSEDED").contains(attempt.state())) {
                return ack("02", "Order already confirmed");
            }
            // Thất bại: hàng vẫn giữ tới hạn gốc để Buyer thanh toán lại (RES-03)
            repository.finishAttempt(reference, "FAILED", null, code);
            repository.paymentTransaction(attempt.paymentId(), reference, "VNPAY_IPN", code, "FAILED");
            return ack("00", "Confirm success");
        }
        if (!DirectOrderRepository.STATUS_PAYMENT_PENDING.equals(order.orderStatus())) {
            // Đơn đã thanh toán bằng attempt khác hoặc đã hết hạn và trả hàng: không ghi nhận lần hai, hoàn ngay khoản này vào ví
            repository.finishAttempt(reference, "LATE_SUCCESS", transaction, code);
            repository.paymentTransaction(attempt.paymentId(), transaction, "VNPAY_IPN_LATE", code, "LATE_SUCCESS");
            lateRefund.refund(order.buyerId(), attempt.amount(), attempt.paymentId(), order.id(), reference);
            repository.history(order.id(), order.orderStatus(), "SYSTEM", null,
                    "VNPay late payment " + reference + " refunded to Luna Cyana wallet");
            log.warn("VNPay success for direct order {} arrived in status {} (reference {}); refunded to wallet",
                    order.id(), order.orderStatus(), reference);
            return ack("02", "Order already confirmed");
        }
        repository.finishAttempt(reference, "SUCCESS", transaction, code);
        repository.setPayment(attempt.paymentId(), "SUCCESS", true);
        repository.paymentTransaction(attempt.paymentId(), transaction, "VNPAY_IPN", code, "SUCCESS");
        repository.expireAttempts(order.id()); // các link khác của đơn không còn dùng được
        // Hàng đã giữ chuyển thành hàng của đơn (RES-05): không trả lại vào tồn; đơn chờ Seller xác nhận
        repository.setStatus(order.id(), DirectOrderRepository.STATUS_PENDING_CONFIRMATION, "PAID");
        repository.settleDebts(order.id());
        repository.history(order.id(), DirectOrderRepository.STATUS_PENDING_CONFIRMATION, "SYSTEM", null, "VNPay payment confirmed");
        return ack("00", "Confirm success");
    }

    // ------------------------------------------------------------------ hết hạn giữ hàng

    public List<Long> dueHolds(int limit) {
        return repository.dueHolds(now(), limit);
    }

    /**
     * Trả hàng về kho cho một đơn VNPAY hết hạn giữ mà chưa thanh toán. Idempotent: đơn không còn chờ thanh toán thì bỏ qua.
     * RES-06: trước khi trả hàng, hỏi VNPAY (QueryDR) các attempt chưa có kết quả; đã trả thì ghi nhận thanh toán; chưa rõ
     * thì chờ lượt sau, tối đa {@code expiry-grace-minutes} sau hạn rồi mới trả hàng.
     *
     * @return true nếu đơn vừa được trả hàng về kho
     */
    @Transactional
    public boolean expireHold(long orderId) {
        OffsetDateTime now = now();
        OrderRow order = repository.lockOrder(orderId).orElse(null);
        if (order == null || !DirectOrderRepository.SOURCE.equals(order.sourceType())
                || !DirectOrderRepository.STATUS_PAYMENT_PENDING.equals(order.orderStatus())
                || order.paymentDeadline() == null || order.paymentDeadline().isAfter(now)
                || repository.inCheckoutGroup(orderId)) {
            return false;
        }
        if (vnpay.enabled()) {
            boolean unknown = false;
            for (Attempt attempt : repository.unresolvedAttempts(orderId)) {
                Map<String, String> result = vnpay.query(attempt.reference(), attempt.paymentUrl());
                if (result.isEmpty()) {
                    unknown = true;
                    continue;
                }
                Map<String, String> settlement = settleVerified(result);
                if (!List.of("00", "02").contains(settlement.get("RspCode"))) {
                    unknown = true;
                }
                OrderRow after = repository.lockOrder(orderId).orElseThrow();
                if (!DirectOrderRepository.STATUS_PAYMENT_PENDING.equals(after.orderStatus())) {
                    return false; // vừa xác nhận đã thanh toán: giữ hàng cho đơn
                }
            }
            if (unknown && order.paymentDeadline().plusMinutes(expiryGraceMinutes).isAfter(now)) {
                return false; // chưa rõ kết quả: chờ lượt sau
            }
        }
        repository.release(orderId);
        repository.expireAttempts(orderId);
        repository.setPayment(repository.paymentOf(orderId), "FAILED", false);
        repository.setStatus(orderId, DirectOrderRepository.STATUS_EXPIRED, "UNPAID");
        repository.history(orderId, DirectOrderRepository.STATUS_EXPIRED, "SYSTEM", null, "Payment reservation expired");
        return true;
    }

    // ------------------------------------------------------------------ kiểm tra

    private void requireBuyer(long buyerId) {
        var state = repository.lockBuyer(buyerId)
                .orElseThrow(() -> ApiException.unauthorized("User no longer exists"));
        if (!state.buyer() || !state.verified() || state.locked()) {
            throw new ApiException(HttpStatus.FORBIDDEN, MSG_NOT_BUYER);
        }
    }

    private static long parseProduct(String publicId) {
        Long id = publicId == null ? null : PublicId.parse(PublicId.PRODUCT, publicId.trim());
        if (id == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Product not found");
        }
        return id;
    }

    /** Sản phẩm đã duyệt, bán trực tiếp, đang ACTIVE, giá hợp lệ; Buyer không phải chủ hàng. */
    private Product purchasable(long buyerId, long productId) {
        Product product = repository.product(productId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Product not found"));
        if (!"APPROVED".equals(product.reviewStatus()) || !DirectOrderRepository.SOURCE.equals(product.salesChannel())
                || !"ACTIVE".equals(product.status()) || product.price() == null || product.price().signum() <= 0) {
            throw new ApiException(HttpStatus.CONFLICT, MSG_NOT_FOR_SALE);
        }
        if (repository.ownsProduct(buyerId, productId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, MSG_OWN_PRODUCT);
        }
        return product;
    }

    private static Map<String, String> ack(String code, String message) {
        return Map.of("RspCode", code, "Message", message);
    }

    private static OffsetDateTime now() {
        return OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }
}
