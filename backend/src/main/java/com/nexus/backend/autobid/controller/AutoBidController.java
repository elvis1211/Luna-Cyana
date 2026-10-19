package com.nexus.backend.autobid.controller;

import com.nexus.backend.autobid.dto.request.AutoBidRequest;
import com.nexus.backend.autobid.dto.response.AutoBidResponse;
import com.nexus.backend.autobid.service.AutoBidService;
import com.nexus.backend.autobid.service.AutoBidService.UpsertResult;
import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint: /api/v1/auto-bids — bật/sửa auto-bid (proxy bidding). */
@RestController
@RequestMapping("/api/v1/auto-bids")
@Tag(name = "AutoBid", description = "Đặt giá tự động (proxy bidding)")
public class AutoBidController {

    private final AutoBidService autoBidService;

    public AutoBidController(AutoBidService autoBidService) {
        this.autoBidService = autoBidService;
    }

    @Operation(summary = "Tạo hoặc cập nhật auto-bid trên một auction (201 khi tạo mới, 200 khi cập nhật)")
    @PutMapping("/{auctionId}")
    public ResponseEntity<AutoBidResponse> upsert(@AuthenticationPrincipal AuthenticatedUser user,
                                                  @PathVariable("auctionId") String auctionId,
                                                  @Valid @RequestBody AutoBidRequest body) {
        UpsertResult result = autoBidService.upsert(user.userId(), auctionId, body);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.body());
    }
}
