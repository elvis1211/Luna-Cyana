package com.nexus.backend.staffops.session;

import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Lên lịch phiên, danh sách phiên và giám sát phiên chỉ đọc của Staff AUCTION (SCRUM-554). */
@RestController
@Tag(name = "Staff Auction Session", description = "Khởi tạo, lên lịch và giám sát phiên (chỉ đọc)")
public class StaffSessionController {

    private final StaffSessionService sessions;
    private final StaffMonitorService monitor;

    public StaffSessionController(StaffSessionService sessions, StaffMonitorService monitor) {
        this.sessions = sessions;
        this.monitor = monitor;
    }

    @GetMapping("/api/v1/staff/auction/sessions/setup")
    @PreAuthorize("hasAuthority('AUCTION.SETUP')")
    public Map<String, Object> setup(@AuthenticationPrincipal AuthenticatedUser user,
                                     @RequestParam(name = "session", required = false) String session,
                                     @RequestParam(name = "draft", required = false) String draft) {
        return sessions.setup(user.userId(), session, draft);
    }

    @Operation(summary = "Xoá một bản nháp phiên của chính mình")
    @DeleteMapping("/api/v1/staff/auction/sessions/drafts/{draftId}")
    @PreAuthorize("hasAuthority('AUCTION.SETUP')")
    @org.springframework.web.bind.annotation.ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void deleteDraft(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String draftId) {
        sessions.deleteDraft(user.userId(), draftId);
    }

    @Operation(summary = "Sửa phiên đã lên lịch khi còn hơn 24 giờ trước giờ mở",
            description = "Cùng body với POST /sessions. Đổi giờ hoặc gỡ lô bị chặn (409) khi đã có người đặt cọc; "
                    + "phiên đã khóa hoặc đã mở trả 409.")
    @PutMapping("/api/v1/staff/auction/sessions/{sessionId}")
    @PreAuthorize("hasAuthority('AUCTION.SCHEDULE')")
    public Map<String, Object> update(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String sessionId,
                                      @RequestBody Map<String, Object> body) {
        return sessions.update(user.userId(), sessionId, body);
    }

    @PutMapping("/api/v1/staff/auction/sessions/draft")
    @PreAuthorize("hasAuthority('AUCTION.SETUP')")
    public Map<String, Object> saveDraft(@AuthenticationPrincipal AuthenticatedUser user, @RequestBody Map<String, Object> body) {
        return sessions.saveDraft(user.userId(), body);
    }

    @Operation(summary = "Xuất bản & lên lịch phiên: mỗi lô thành một phiên SCHEDULED, audit AUCTION_SCHEDULED")
    @PostMapping("/api/v1/staff/auction/sessions")
    @PreAuthorize("hasAuthority('AUCTION.SCHEDULE')")
    public Map<String, Object> publish(@AuthenticationPrincipal AuthenticatedUser user, @RequestBody Map<String, Object> body) {
        return sessions.publish(user.userId(), body);
    }

    @GetMapping("/api/v1/staff/auction/sessions")
    @PreAuthorize("hasAuthority('AUCTION.VIEW')")
    public Map<String, Object> list(@AuthenticationPrincipal AuthenticatedUser user,
                                    @RequestParam(required = false) String tab, @RequestParam(required = false) String q,
                                    @RequestParam(required = false) String status, @RequestParam(required = false) String kind,
                                    @RequestParam(required = false) String sort, @RequestParam(required = false) Integer page,
                                    @RequestParam(required = false) Integer size) {
        return sessions.list(user == null ? null : user.userId(), tab, q, status, kind, sort, page, size);
    }

    @Operation(summary = "Giám sát phiên chỉ đọc (BR-STA-05): lô hiện tại, lịch sử bid ẩn danh, lô kế tiếp")
    @GetMapping("/api/v1/staff/auctions/{auctionId}/monitor")
    @PreAuthorize("hasAuthority('AUCTION.VIEW')")
    public Map<String, Object> monitor(@PathVariable String auctionId) {
        return monitor.monitor(auctionId);
    }
}
