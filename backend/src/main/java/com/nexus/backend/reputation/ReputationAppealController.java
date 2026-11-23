package com.nexus.backend.reputation;

import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.math.BigDecimal;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Khiếu nại điểm uy tín (người dùng, SUPPORT, ADMIN) và quản lý điểm của Admin (BR-REP-02, BR-REP-03 v0.8). */
@RestController
@Tag(name = "Reputation appeal & admin", description = "Khiếu nại điểm uy tín, mở khoá và điều chỉnh điểm")
public class ReputationAppealController {

    private final ReputationAppealService appeals;
    private final ReputationAdminService admin;

    public ReputationAppealController(ReputationAppealService appeals, ReputationAdminService admin) {
        this.appeals = appeals;
        this.admin = admin;
    }

    public record AppealRequest(String history_id, String reason) {
    }

    public record ProposalRequest(String recommendation, String note) {
    }

    public record NoteRequest(String note) {
    }

    public record AdjustRequest(String role, Integer delta, String reason) {
    }

    public record UnlockRequest(String role, BigDecimal score, String reason) {
    }

    // ------------------------------------------------------------------ Buyer / Seller

    @Operation(summary = "Gửi khiếu nại một lần bị trừ điểm (trong 7 ngày kể từ khi bị trừ); tạo task cho SUPPORT")
    @PostMapping("/api/v1/reputation/appeals")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('BUYER','SELLER')")
    public Map<String, Object> create(@AuthenticationPrincipal AuthenticatedUser user, @RequestBody(required = false) AppealRequest body) {
        return appeals.create(user.userId(), body == null ? null : body.history_id(), body == null ? null : body.reason());
    }

    @Operation(summary = "Các khiếu nại điểm của chính mình, mới nhất trước")
    @GetMapping("/api/v1/reputation/appeals")
    @PreAuthorize("hasAnyRole('BUYER','SELLER')")
    public Map<String, Object> mine(@AuthenticationPrincipal AuthenticatedUser user) {
        return appeals.listMine(user.userId());
    }

    // ------------------------------------------------------------------ Staff SUPPORT

    @Operation(summary = "Danh sách khiếu nại điểm (lọc status: PENDING_SUPPORT, PENDING_ADMIN, APPROVED, REJECTED)")
    @GetMapping("/api/v1/staff/support/reputation-appeals")
    @PreAuthorize("hasAuthority('COMPLAINT.VIEW')")
    public Map<String, Object> staffList(@RequestParam(required = false) String status) {
        return appeals.list(status);
    }

    @GetMapping("/api/v1/staff/support/reputation-appeals/{appealId}")
    @PreAuthorize("hasAuthority('COMPLAINT.VIEW')")
    public Map<String, Object> staffDetail(@PathVariable String appealId) {
        return appeals.detail(appealId);
    }

    @Operation(summary = "SUPPORT đề xuất ACCEPT/REJECT kèm ghi chú (phải đang giữ task REPUTATION_APPEAL); chuyển Admin duyệt")
    @PostMapping("/api/v1/staff/support/reputation-appeals/{appealId}/proposal")
    @PreAuthorize("hasAuthority('COMPLAINT.HANDLE')")
    public Map<String, Object> propose(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String appealId,
                                       @RequestBody(required = false) ProposalRequest body) {
        return appeals.propose(user.userId(), appealId, body == null ? null : body.recommendation(), body == null ? null : body.note());
    }

    // ------------------------------------------------------------------ ADMIN

    @Operation(summary = "Admin xem khiếu nại điểm (mặc định mọi trạng thái)")
    @GetMapping("/api/v1/admin/reputation/appeals")
    public Map<String, Object> adminAppeals(@RequestParam(required = false) String status) {
        return appeals.list(status);
    }

    @GetMapping("/api/v1/admin/reputation/appeals/{appealId}")
    public Map<String, Object> adminAppeal(@PathVariable String appealId) {
        return appeals.detail(appealId);
    }

    @Operation(summary = "Admin chấp nhận khiếu nại: ghi dòng đảo hoàn điểm trong sổ cái")
    @PostMapping("/api/v1/admin/reputation/appeals/{appealId}/approve")
    public Map<String, Object> approve(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String appealId,
                                       @RequestBody(required = false) NoteRequest body) {
        return appeals.decide(user.userId(), appealId, true, body == null ? null : body.note());
    }

    @Operation(summary = "Admin từ chối khiếu nại (bắt buộc ghi chú)")
    @PostMapping("/api/v1/admin/reputation/appeals/{appealId}/reject")
    public Map<String, Object> reject(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String appealId,
                                      @RequestBody(required = false) NoteRequest body) {
        return appeals.decide(user.userId(), appealId, false, body == null ? null : body.note());
    }

    @Operation(summary = "Danh sách điểm Buyer/Seller; lọc role, level (NORMAL/WARNING/RESTRICTED/LOCKED), locked, q")
    @GetMapping("/api/v1/admin/reputation/users")
    public Map<String, Object> users(@RequestParam(required = false) String role, @RequestParam(required = false) String level,
                                     @RequestParam(required = false) Boolean locked, @RequestParam(required = false) String q,
                                     @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return admin.list(role, level, locked, q, page, size);
    }

    @GetMapping("/api/v1/admin/reputation/users/{userId}")
    public Map<String, Object> user(@PathVariable String userId) {
        return admin.detail(userId);
    }

    @Operation(summary = "Admin điều chỉnh điểm thủ công (delta khác 0, bắt buộc lý do); điểm kẹp trong 0-100")
    @PostMapping("/api/v1/admin/reputation/users/{userId}/adjust")
    public Map<String, Object> adjust(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String userId,
                                      @RequestBody(required = false) AdjustRequest body) {
        return admin.adjust(user.userId(), userId, body == null ? null : body.role(), body == null ? null : body.delta(),
                body == null ? null : body.reason());
    }

    @Operation(summary = "Admin mở khoá tài khoản bị khoá tự động; điểm mới bắt buộc từ 20 đến 100, bắt buộc lý do")
    @PostMapping("/api/v1/admin/reputation/users/{userId}/unlock")
    public Map<String, Object> unlock(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String userId,
                                      @RequestBody(required = false) UnlockRequest body) {
        return admin.unlock(user.userId(), userId, body == null ? null : body.role(), body == null ? null : body.score(),
                body == null ? null : body.reason());
    }
}
