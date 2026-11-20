package com.nexus.backend.order.entity;

import com.nexus.backend.discount.entity.DiscountCode;
import com.nexus.backend.user.entity.User;
import com.nexus.backend.user.entity.UserAddress;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.DynamicInsert;

/** Bảng commerce.orders */
@Entity
@Table(name = "orders", schema = "commerce")
@DynamicInsert
@Getter
@Setter
@NoArgsConstructor
public class Order {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "order_id")
    private Long orderId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "discount_id")
    private DiscountCode discountCode;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "address_id", nullable = false)
    private UserAddress address;

    @Column(name = "order_time", nullable = false)
    private OffsetDateTime orderTime;

    @Column(name = "order_status", nullable = false, length = 30)
    private String orderStatus;

    @Column(name = "payment_deadline")
    private OffsetDateTime paymentDeadline;

    @Column(name = "shipping_fee", nullable = false, precision = 18, scale = 2)
    private BigDecimal shippingFee;

    @Column(name = "tax", nullable = false, precision = 18, scale = 2)
    private BigDecimal tax;

    @Column(name = "subtotal_amount", nullable = false, precision = 18, scale = 2)
    private BigDecimal subtotalAmount;

    @Column(name = "total_amount", nullable = false, precision = 18, scale = 2)
    private BigDecimal totalAmount;

    // --- V34: module đơn hàng. order_status và payment_status là hai cột riêng. ---

    /** Single Seller when all lines share one owner; null for a multi-Seller checkout. */
    @Column(name = "seller_id")
    private Long sellerId;

    /** UNPAID | PENDING | PAID | HELD (xem PaymentStatus). */
    @Column(name = "payment_status", nullable = false, length = 20)
    private String paymentStatus;

    /** AUCTION | BUY_NOW | DIRECT_SALE (xem OrderSource). */
    @Column(name = "source_type", nullable = false, length = 20)
    private String sourceType;

    @Column(name = "checkout_id")
    private UUID checkoutId;

    @Column(name = "payment_method_code", length = 30)
    private String paymentMethodCode;

    @Column(name = "platform_fee", nullable = false, precision = 18, scale = 2)
    private BigDecimal platformFee;

    // Để sprint 6 gắn xác nhận 30 phút và huỷ đơn.
    @Column(name = "confirm_deadline")
    private OffsetDateTime confirmDeadline;

    @Column(name = "confirmed_at")
    private OffsetDateTime confirmedAt;

    @Column(name = "cancelled_at")
    private OffsetDateTime cancelledAt;

    @Column(name = "cancel_reason", columnDefinition = "TEXT")
    private String cancelReason;

    @Column(name = "cancelled_by", length = 20)
    private String cancelledBy;
}
