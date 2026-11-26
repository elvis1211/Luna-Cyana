package com.nexus.backend.wallet.controller;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.wallet.service.SellerWalletService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import com.nexus.backend.wallet.service.WalletTopupService;
import com.nexus.backend.wallet.service.WalletTopupService.Topup;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Ví Luna Cyana của Seller: số dư và lịch sử giao dịch (giải ngân, hoàn phí, phí gửi trả, phí ký gửi...). */
@PreAuthorize("hasRole('SELLER')")
@RestController
@RequestMapping("/api/v1/seller/wallet")
@Tag(name = "Seller Wallet", description = "Ví Luna Cyana của Seller")
public class SellerWalletController {

    private final SellerWalletService wallets;
    private final WalletTopupService topups;

    public SellerWalletController(SellerWalletService wallets, WalletTopupService topups) {
        this.wallets = wallets;
        this.topups = topups;
    }

    public record TopupRequest(@NotNull @DecimalMin("10000") @DecimalMax("50000000") @Digits(integer = 8, fraction = 0) BigDecimal amount) {}

    @Operation(summary = "Seller nạp ví bằng VNPAY (để trả phí ký gửi, phí gửi trả); trả link thanh toán, VNPAY quay về /seller/wallet")
    @PostMapping("/topups")
    public Topup createTopup(@AuthenticationPrincipal AuthenticatedUser user, @RequestHeader("Idempotency-Key") UUID key,
            @Valid @RequestBody TopupRequest body, HttpServletRequest request) {
        return topups.createForSeller(user.userId(), key, body.amount(), request.getRemoteAddr());
    }

    @Operation(summary = "Xác nhận kết quả VNPAY khi trình duyệt quay về trang ví Seller")
    @PostMapping("/topups/return")
    public Topup topupReturn(@AuthenticationPrincipal AuthenticatedUser user, @RequestBody Map<String, String> fields) {
        return topups.returnForSeller(user.userId(), fields);
    }

    @Operation(summary = "Trạng thái một lần nạp ví của Seller")
    @GetMapping("/topups/{reference}")
    public Topup topup(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String reference) {
        return topups.getForSeller(user.userId(), reference);
    }

    @Operation(summary = "Số dư, tiền đang giữ, khoản phí chờ trừ và giao dịch gần nhất của ví Seller")
    @GetMapping
    public Map<String, Object> wallet(@AuthenticationPrincipal AuthenticatedUser user) {
        return wallets.wallet(user.userId());
    }
}
