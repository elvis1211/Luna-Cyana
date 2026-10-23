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
    public CheckoutController(CheckoutService service) { this.service=service; }
    @GetMapping("/options")
    public Options options(@AuthenticationPrincipal AuthenticatedUser user) { return service.options(user.userId()); }
    @PutMapping("/address")
    public Address saveAddress(@AuthenticationPrincipal AuthenticatedUser user, @Valid @RequestBody Address address) {
        return service.saveAddress(user.userId(),address);
    }
    @PostMapping("/checkouts")
    public Session start(@AuthenticationPrincipal AuthenticatedUser user, @RequestHeader("Idempotency-Key") UUID key) {
        return service.start(user.userId(),key);
    }
    @GetMapping("/checkouts/current")
    public Session current(@AuthenticationPrincipal AuthenticatedUser user) { return service.current(user.userId()); }
    @GetMapping("/checkouts/{id}")
    public Session get(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID id) { return service.get(user.userId(),id); }
    @PostMapping("/checkouts/{id}/pay")
    public Session pay(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID id, @Valid @RequestBody PaymentRequest request) {
        return service.pay(user.userId(),id,request);
    }
}
