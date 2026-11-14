package com.nexus.backend.watchlist.controller;

import com.nexus.backend.common.security.BlockSeller;
import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.watchlist.dto.WatchlistMutationResponse;
import com.nexus.backend.watchlist.dto.WatchlistRequest;
import com.nexus.backend.watchlist.service.WatchlistService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint: /api/v1/watchlist — icon bookmark trên thẻ lot (GET danh sách watchlist chưa làm). */
@BlockSeller // SCRUM-519: Seller nhận 403
@RestController
@RequestMapping("/api/v1/watchlist")
@Tag(name = "Watchlist", description = "Theo dõi auction của người mua")
public class WatchlistController {

    private final WatchlistService watchlistService;

    public WatchlistController(WatchlistService watchlistService) {
        this.watchlistService = watchlistService;
    }

    @Operation(summary = "Thêm auction vào watchlist (201 thêm mới, 200 đã có sẵn)")
    @PostMapping({"", "/"})
    public ResponseEntity<WatchlistMutationResponse> add(@AuthenticationPrincipal AuthenticatedUser user,
                                                         @RequestBody WatchlistRequest request) {
        WatchlistService.AddResult result = watchlistService.add(user.userId(), request.auctionId());
        return ResponseEntity.status(result.added() ? HttpStatus.CREATED : HttpStatus.OK).body(result.body());
    }

    @Operation(summary = "Bỏ auction khỏi watchlist (404 nếu không có trong watchlist)")
    @DeleteMapping("/{auctionId}")
    public WatchlistMutationResponse remove(@AuthenticationPrincipal AuthenticatedUser user,
                                            @PathVariable String auctionId) {
        return watchlistService.remove(user.userId(), auctionId);
    }
}
