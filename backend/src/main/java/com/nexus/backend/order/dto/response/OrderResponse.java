package com.nexus.backend.order.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * Đơn hàng cho cả Buyer và Seller (cùng cấu trúc, AC-02). order_status và payment_status là hai trường riêng (AC-03).
 * Danh sách chỉ có phần tóm tắt + items; các trường chi tiết (shipping_address, shipments, status_history...) chỉ có ở
 * GET .../{id} nên bị bỏ khỏi JSON khi null (voucher_code và payment_deadline cũng bỏ khi đơn không có).
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record OrderResponse(
        @JsonProperty("order_id") String orderId,
        @JsonProperty("source_type") String sourceType,
        @JsonProperty("order_status") String orderStatus,
        @JsonProperty("payment_status") String paymentStatus,
        @JsonProperty("payment_method") String paymentMethod,
        @JsonProperty("order_time") OffsetDateTime orderTime,
        @JsonProperty("buyer_id") String buyerId,
        @JsonProperty("seller_id") String sellerId,
        @JsonProperty("subtotal_amount") BigDecimal subtotalAmount,
        @JsonProperty("discount_amount") BigDecimal discountAmount,
        @JsonProperty("shipping_fee") BigDecimal shippingFee,
        @JsonProperty("tax") BigDecimal tax,
        @JsonProperty("platform_fee") BigDecimal platformFee,
        @JsonProperty("deposit_applied") BigDecimal depositApplied,
        @JsonProperty("total_amount") BigDecimal totalAmount,
        @JsonProperty("items") List<OrderItemResponse> items,
        // --- voucher/hạn thanh toán: null thì bỏ; ba trường cuối chỉ có ở chi tiết ---
        @JsonProperty("voucher_code") String voucherCode,
        @JsonProperty("payment_deadline") OffsetDateTime paymentDeadline,
        @JsonProperty("shipping_address") ShippingAddressResponse shippingAddress,
        @JsonProperty("shipments") List<OrderShipmentResponse> shipments,
        @JsonProperty("status_history") List<OrderStatusEntryResponse> statusHistory,
        /** SELLER_ITEMS omits checkout-wide amounts until fee allocation is specified. */
        @JsonProperty("amounts_scope") String amountsScope,
        /** UI-02: nợ phí ship cũ (Buyer từ chối nhận COD trước đó) đã cộng vào tổng của đơn này; 0 khi không có */
        @JsonProperty("debt_collected") BigDecimal debtCollected) {

    public OrderResponse withItems(List<OrderItemResponse> newItems) {
        return new OrderResponse(orderId, sourceType, orderStatus, paymentStatus, paymentMethod, orderTime, buyerId, sellerId,
                subtotalAmount, discountAmount, shippingFee, tax, platformFee, depositApplied, totalAmount, newItems,
                voucherCode, paymentDeadline, shippingAddress, shipments, statusHistory, amountsScope, debtCollected);
    }

    public OrderResponse withDetail(ShippingAddressResponse address, List<OrderShipmentResponse> newShipments,
                                    List<OrderStatusEntryResponse> history) {
        return new OrderResponse(orderId, sourceType, orderStatus, paymentStatus, paymentMethod, orderTime, buyerId, sellerId,
                subtotalAmount, discountAmount, shippingFee, tax, platformFee, depositApplied, totalAmount, items,
                voucherCode, paymentDeadline, address, newShipments, history, amountsScope, debtCollected);
    }

    public OrderResponse forSeller(String seller) {
        if (seller.equals(sellerId)) return this;
        BigDecimal ownSubtotal = items.stream().map(OrderItemResponse::lineTotal).reduce(BigDecimal.ZERO, BigDecimal::add);
        String ownSource = items.stream().map(OrderItemResponse::sourceType).distinct().count() == 1
                ? items.getFirst().sourceType() : "AUCTION";
        return new OrderResponse(orderId, ownSource, orderStatus, paymentStatus, paymentMethod, orderTime, buyerId, seller,
                ownSubtotal, null, null, null, null, null, null, items, null, paymentDeadline,
                shippingAddress, shipments, statusHistory, "SELLER_ITEMS", null);
    }
}
