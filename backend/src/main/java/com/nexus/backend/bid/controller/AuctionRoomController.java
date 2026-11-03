package com.nexus.backend.bid.controller;

import com.nexus.backend.bid.dto.response.AuctionRoomResponse;
import com.nexus.backend.bid.service.AuctionRoomService;
import com.nexus.backend.bid.service.AuctionStreamService;
import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/** Endpoint: /api/v1/bids/room — dữ liệu sống của phòng đấu giá. */
@RestController
@RequestMapping("/api/v1/bids/room")
@Tag(name = "AuctionRoom", description = "Dữ liệu sống của phòng đấu giá")
public class AuctionRoomController {

    private final AuctionRoomService roomService;
    private final AuctionStreamService streamService;

    public AuctionRoomController(AuctionRoomService roomService, AuctionStreamService streamService) {
        this.roomService = roomService;
        this.streamService = streamService;
    }

    @Operation(summary = "Toàn bộ dữ liệu phòng đấu giá: auction, bid log, giá tối thiểu kế tiếp, cọc và auto-bid của tôi")
    @GetMapping("/{auctionId}")
    public AuctionRoomResponse room(Authentication authentication, @PathVariable("auctionId") String auctionId) {
        AuthenticatedUser user = (AuthenticatedUser) authentication.getPrincipal();
        return roomService.room(user.userId(), auctionId, !isStaffOnly(authentication));
    }

    @Operation(summary = "SSE: event \"update\" mỗi khi giá, giờ kết thúc hoặc trạng thái của phiên đổi (tối đa 1 lần/giây)",
            description = "Phiên không mở -> 410. Quá 5 kết nối của một user -> 429; server hết chỗ -> 503.")
    @GetMapping(value = "/{auctionId}/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(Authentication authentication,
                             @PathVariable("auctionId") String auctionId,
                             HttpServletResponse response) {
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-cache");
        response.setHeader("X-Accel-Buffering", "no"); // nginx không giữ event lại trong buffer
        AuthenticatedUser user = (AuthenticatedUser) authentication.getPrincipal();
        return streamService.subscribe(user.userId(), auctionId);
    }

    /** Cọc và auto-bid không cấp cho tài khoản chỉ có role STAFF (giống STAFF_BLOCKED_ENDPOINTS trong SecurityConfig). */
    private static boolean isStaffOnly(Authentication authentication) {
        boolean staff = false;
        boolean otherRole = false;
        for (GrantedAuthority authority : authentication.getAuthorities()) {
            String name = authority.getAuthority();
            staff |= "ROLE_STAFF".equals(name);
            otherRole |= name != null && name.startsWith("ROLE_") && !"ROLE_STAFF".equals(name);
        }
        return staff && !otherRole;
    }
}
