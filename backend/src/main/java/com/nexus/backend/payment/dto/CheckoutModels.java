package com.nexus.backend.payment.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class CheckoutModels {
    private CheckoutModels() {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "CheckoutAddress", requiredProperties = {"name", "phone", "street", "city"})
    public record Address(
        @NotBlank @Size(max=150) String name,
        @NotBlank @Pattern(regexp="^[+\\d][\\d\\s().-]{7,19}$") String phone,
        @NotBlank @Size(max=255) String street,
        @NotBlank @Size(max=100) String city,
        @Size(max=100) String district, @Size(max=100) String ward) {
        public Address normalized() { return new Address(name.trim(), phone.trim(), street.trim(), city.trim(),
            district==null?"":district.trim(),ward==null?"":ward.trim()); }
    }
    public record PaymentRequest(@NotNull @Valid Address address, @NotBlank String shippingId,
        @NotBlank String method, @NotNull @DecimalMin("0") @Digits(integer=16, fraction=2) BigDecimal expectedTotal,
        @NotNull @AssertTrue(message="Review and accept the payment details first") Boolean accepted) {}
    /** One GHN parcel per vault; all parcels go to the same delivery address. */
    public record Parcel(String warehouse, BigDecimal fee) {}
    public record Shipping(String id, String name, String days, BigDecimal fee, boolean enabled, List<Parcel> parcels) {
        public Shipping(String id,String name,String days,BigDecimal fee,boolean enabled) { this(id,name,days,fee,enabled,List.of()); }
        public Shipping(String id,String name,String days,BigDecimal fee) { this(id,name,days,fee,true); }
    }
    public record Method(String id, boolean enabled, String description) {}
    public record Options(BigDecimal walletBalance, List<Shipping> shippingOptions, List<Method> methods, Address address) {}
    public record Delivery(Address address, String shippingId) {}
    public record Receipt(BigDecimal total, BigDecimal shipping, String method, OffsetDateTime paidAt,
                          String paymentId, BigDecimal depositApplied) {}
    public record Session(UUID id, List<Map<String,Object>> items, BigDecimal subtotal, BigDecimal discount,
        String voucher, BigDecimal tax, BigDecimal depositCredit, OffsetDateTime createdAt,
        OffsetDateTime expiresAt, String status, String orderId, Delivery delivery, Receipt receipt,
        String paymentUrl, BigDecimal pendingTotal, BigDecimal pendingShipping) {
        public Session(UUID id, List<Map<String,Object>> items, BigDecimal subtotal, BigDecimal discount,
            String voucher, BigDecimal tax, BigDecimal depositCredit, OffsetDateTime createdAt,
            OffsetDateTime expiresAt, String status, String orderId, Delivery delivery, Receipt receipt) {
            this(id,items,subtotal,discount,voucher,tax,depositCredit,createdAt,expiresAt,status,orderId,delivery,receipt,null,null,null);
        }
    }
}
