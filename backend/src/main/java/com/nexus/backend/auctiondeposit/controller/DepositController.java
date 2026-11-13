package com.nexus.backend.auctiondeposit.controller;

import com.nexus.backend.common.security.BlockSeller;
import com.nexus.backend.auctiondeposit.dto.request.RegisterDepositRequest;
import com.nexus.backend.auctiondeposit.dto.response.DepositRequirementResponse;
import com.nexus.backend.auctiondeposit.dto.response.RegisterDepositResponse;
import com.nexus.backend.auctiondeposit.service.DepositService;
import com.nexus.backend.auctiondeposit.service.DepositService.RegisterResult;
import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint: /api/v1/deposits — đặt cọc để vào phòng đấu giá. */
@RestController
@RequestMapping("/api/v1/deposits")
@Tag(name = "Deposit", description = "Đặt cọc tham gia đấu giá")
public class DepositController {

    private final DepositService depositService;

    public DepositController(DepositService depositService) {
        this.depositService = depositService;
    }

    @Operation(summary = "Số tiền cọc yêu cầu, số dư ví khả dụng và trạng thái đăng ký của tôi")
    @GetMapping("/requirement")
    public DepositRequirementResponse requirement(@AuthenticationPrincipal AuthenticatedUser user,
                                                  @RequestParam(name = "auction_id", required = false) String auctionId) {
        return depositService.requirement(user.userId(), auctionId);
    }

    @Operation(summary = "Khoá cọc để tham gia đấu giá (201 khi vừa khoá, 200 khi đã đăng ký từ trước)")
    @BlockSeller // SCRUM-519: Seller nhận 403
    @PostMapping("/register")
    public ResponseEntity<RegisterDepositResponse> register(@AuthenticationPrincipal AuthenticatedUser user,
                                                            @Valid @RequestBody RegisterDepositRequest body) {
        RegisterResult result = depositService.register(user.userId(), body.auctionId());
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.body());
    }
}
