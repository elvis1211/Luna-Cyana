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
import com.nexus.backend.auction.dto.response.AuctionListResponse;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint: /api/v1/watchlist — nút theo dõi trên thẻ lot và trang Đang theo dõi của Buyer. */
@BlockSeller // SCRUM-519: Seller nhận 403
@RestController
@RequestMapping("/api/v1/watchlist")
@Tag(name = "Watchlist", description = "Theo dõi auction của người mua")
public class WatchlistController {

    private final WatchlistService watchlistService;

    public WatchlistController(WatchlistService watchlistService) {
        this.watchlistService = watchlistService;
    }

    @Operation(summary = "Các phiên đang theo dõi (cùng dạng thẻ với /auction/auction_list)",
            description = "tab: LIVE_NOW / UPCOMING / ENDED (bỏ trống = mọi trạng thái công khai). "
                    + "Sắp xếp: đang diễn ra -> sắp diễn ra -> đã kết thúc.")
    @GetMapping({"", "/"})
    public AuctionListResponse list(@AuthenticationPrincipal AuthenticatedUser user,
                                    @RequestParam(name = "tab", required = false) String tab,
                                    @RequestParam(name = "page", defaultValue = "1") int page,
                                    @RequestParam(name = "page_size", defaultValue = "12") int pageSize) {
        return watchlistService.list(user.userId(), tab, page, pageSize);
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
