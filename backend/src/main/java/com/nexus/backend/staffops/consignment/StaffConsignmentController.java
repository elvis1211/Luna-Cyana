package com.nexus.backend.staffops.consignment;

import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Staff AUCTION thẩm định ký gửi (SCRUM-554). Namespace /staff/auction/** tách khỏi /staff/auctions/{id} (SCRUM-543). */
@RestController
@RequestMapping("/api/v1/staff/auction")
@Tag(name = "Staff Auction Consignment", description = "Hàng đợi và thẩm định ký gửi của nhóm AUCTION")
public class StaffConsignmentController {

    private final StaffConsignmentService service;

    public StaffConsignmentController(StaffConsignmentService service) {
        this.service = service;
    }

    @Operation(summary = "Hàng đợi CONSIGNMENT_REQUEST kèm thông tin hồ sơ; tab ALL|OPEN|IN_PROGRESS|DONE")
    @GetMapping("/consignment-queue")
    @PreAuthorize("hasAuthority('CONSIGNMENT.VIEW')")
    public Map<String, Object> queue(@AuthenticationPrincipal AuthenticatedUser user,
                                     @RequestParam(required = false) String tab, @RequestParam(required = false) String q,
                                     @RequestParam(required = false) String category, @RequestParam(required = false) String sort,
                                     @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return service.queue(user.userId(), tab, q, category, sort, page, size);
    }

    @GetMapping("/consignments/{consignmentId}/appraisal")
    @PreAuthorize("hasAuthority('CONSIGNMENT.VIEW')")
    public Map<String, Object> appraisal(@PathVariable String consignmentId) {
        return service.appraisal(consignmentId);
    }

    @Operation(summary = "Đề xuất giá lên phiên (Reserve ≥ giá khởi điểm, bước giá ≥ 5%), đóng task, audit PROPOSAL_CREATED")
    @PostMapping("/consignments/{consignmentId}/proposal")
    @PreAuthorize("hasAuthority('CONSIGNMENT.PROPOSE')")
    public Map<String, Object> propose(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String consignmentId,
                                       @RequestBody Map<String, Object> body) {
        return service.propose(user.userId(), consignmentId, body);
    }

    public record NoteRequest(String note) {
    }

    @PostMapping("/consignments/{consignmentId}/inspection")
    @PreAuthorize("hasAuthority('CONSIGNMENT.PROPOSE')")
    public Map<String, Object> inspection(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String consignmentId,
                                          @RequestBody(required = false) NoteRequest body) {
        return service.inspection(user.userId(), consignmentId, body == null ? null : body.note());
    }

    public record ReasonRequest(String reason) {
    }

    @PostMapping("/consignments/{consignmentId}/reject")
    @PreAuthorize("hasAuthority('CONSIGNMENT.PROPOSE')")
    public Map<String, Object> reject(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String consignmentId,
                                      @RequestBody(required = false) ReasonRequest body) {
        return service.reject(user.userId(), consignmentId, body == null ? null : body.reason());
    }

    /** decision: MATCH | ADJUST | WITHDRAW | REJECT; note bắt buộc trừ MATCH; proposal (như /proposal) bắt buộc khi ADJUST */
    public record PremiumCheckRequest(String decision, String note, Map<String, Object> proposal) {
    }

    @Operation(summary = "Kết luận kiểm tra hàng Premium (phải giữ task PREMIUM_CHECK): MATCH, ADJUST, WITHDRAW, REJECT",
            description = "MATCH: đủ điều kiện xếp lịch. ADJUST: gửi báo giá điều chỉnh (tier thấp hơn hoàn chênh lệch khi Seller đồng ý). "
                    + "WITHDRAW: giữ 20%, hoàn 80%, trả hàng. REJECT: không hoàn phí, trả hàng, trừ 30 điểm Seller.")
    @PostMapping("/consignments/{consignmentId}/premium-check")
    @PreAuthorize("hasAuthority('CONSIGNMENT.PROPOSE')")
    public Map<String, Object> premiumCheck(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String consignmentId,
                                            @RequestBody(required = false) PremiumCheckRequest body) {
        return service.premiumCheck(user.userId(), consignmentId, body == null ? null : body.decision(),
                body == null ? null : body.note(), body == null ? null : body.proposal());
    }
}
