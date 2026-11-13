package com.nexus.backend.wallet.controller;

import com.nexus.backend.common.security.BlockSeller;
import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.wallet.service.WalletTopupService;
import com.nexus.backend.wallet.service.WalletTopupService.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/wallet")
public class BuyerWalletController {
    private final WalletTopupService service;
    public BuyerWalletController(WalletTopupService service) { this.service=service; }
    public record TopupRequest(@NotNull @DecimalMin("10000") @DecimalMax("50000000") @Digits(integer=8,fraction=0) BigDecimal amount) {}
    @GetMapping
    public Wallet wallet(@AuthenticationPrincipal AuthenticatedUser user) { return service.wallet(user.userId()); }
    @BlockSeller // SCRUM-519: Seller nhận 403
    @PostMapping("/topups")
    public Topup create(@AuthenticationPrincipal AuthenticatedUser user,@RequestHeader("Idempotency-Key") UUID key,
        @Valid @RequestBody TopupRequest body,jakarta.servlet.http.HttpServletRequest request) {
        return service.create(user.userId(),key,body.amount(),request.getRemoteAddr());
    }
    @BlockSeller // SCRUM-519: Seller nhận 403
    @PostMapping("/topups/return")
    public Topup paymentReturn(@AuthenticationPrincipal AuthenticatedUser user,@RequestBody java.util.Map<String,String> fields) {
        return service.returnFromGateway(user.userId(),fields);
    }
    @BlockSeller // SCRUM-519: Seller nhận 403
    @GetMapping("/topups/{reference}")
    public Topup get(@AuthenticationPrincipal AuthenticatedUser user,@PathVariable String reference) { return service.get(user.userId(),reference); }
}
