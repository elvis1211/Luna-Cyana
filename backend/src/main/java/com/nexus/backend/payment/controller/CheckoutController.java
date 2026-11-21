package com.nexus.backend.payment.controller;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.payment.dto.CheckoutModels.*;
import com.nexus.backend.payment.service.CheckoutService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/payments")
@Tag(name="Payment", description="Buyer checkout and idempotent Nexus wallet settlement")
public class CheckoutController {
    private final CheckoutService service;
    private final com.nexus.backend.wallet.service.WalletTopupService topups;
    private final com.nexus.backend.order.service.DirectOrderService directOrders;
    public CheckoutController(CheckoutService service, com.nexus.backend.wallet.service.WalletTopupService topups,
                              com.nexus.backend.order.service.DirectOrderService directOrders) {
        this.service=service; this.topups=topups; this.directOrders=directOrders;
    }
    @GetMapping("/options")
    public Options options(@AuthenticationPrincipal AuthenticatedUser user) { return service.options(user.userId()); }
    @PostMapping("/checkouts")
    public Session start(@AuthenticationPrincipal AuthenticatedUser user, @RequestHeader("Idempotency-Key") UUID key) {
        return service.start(user.userId(),key);
    }
    @GetMapping("/checkouts/current")
    public Session current(@AuthenticationPrincipal AuthenticatedUser user) { return service.current(user.userId()); }
    @GetMapping("/checkouts/{id}")
    public Session get(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID id) { return service.get(user.userId(),id); }
    public record VoucherRequest(@jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max=40) String code) {}
    @PutMapping("/checkouts/{id}/voucher")
    public Session voucher(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID id, @Valid @RequestBody VoucherRequest request) {
        return service.voucher(user.userId(),id,request.code());
    }
    @DeleteMapping("/checkouts/{id}/voucher")
    public Session removeVoucher(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID id) {
        return service.voucher(user.userId(),id,null);
    }
    @PostMapping("/checkouts/{id}/pay")
    public Session pay(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID id, @Valid @RequestBody PaymentRequest request, jakarta.servlet.http.HttpServletRequest http) {
        return service.pay(user.userId(),id,request,http.getRemoteAddr());
    }
    @PostMapping("/checkouts/{id}/shipping-quote")
    public Shipping quote(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID id, @Valid @RequestBody Address address) {
        return service.quote(user.userId(),id,address);
    }
    @GetMapping("/checkouts/{id}/shipment")
    public java.util.List<java.util.Map<String,Object>> shipment(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID id) {
        return service.shipment(user.userId(),id);
    }
    @GetMapping("/vnpay/ipn")
    public java.util.Map<String,String> ipn(@RequestParam org.springframework.util.MultiValueMap<String,String> input) {
        if (input.values().stream().anyMatch(v -> v.size()!=1)) return java.util.Map.of("RspCode","97","Message","Duplicate parameters");
        try {
            var fields=input.toSingleValueMap();
            String ref=fields.getOrDefault("vnp_TxnRef","");
            // 'T' = nạp ví, 'DS' = đơn bán giá cố định; mã checkout là hex chữ thường nên không trùng tiền tố
            if (ref.startsWith(com.nexus.backend.order.service.DirectOrderService.REFERENCE_PREFIX)) return directOrders.ipn(fields);
            return ref.startsWith("T")?topups.ipn(fields):service.ipn(fields);
        }
        catch (Exception e) { return java.util.Map.of("RspCode","99","Message","Unable to confirm. Please retry"); }
    }
}
