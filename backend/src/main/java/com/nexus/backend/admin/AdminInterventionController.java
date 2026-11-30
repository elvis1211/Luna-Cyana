package com.nexus.backend.admin;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffops.common.Ops;
import com.nexus.backend.staffops.common.OpsFiles;
import com.nexus.backend.staffops.common.OpsJdbc;
import com.nexus.backend.staffops.session.AuctionCancelService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;

/**
 * Trang "Can thiệp" của Admin (v0.8 mục 6.8, 9.2): đơn hủy phiên từ ngưỡng 50 triệu do nhóm AUCTION trình. Dùng chung dữ liệu với
 * /api/v1/admin/auction-cancellations; trả thêm số cọc phải hoàn và số bidder. v0.8 không có tạm dừng phiên nên auction_frozen luôn false.
 */
@RestController
@RequestMapping("/api/v1/admin/interventions")
@Tag(name = "Admin Interventions", description = "Đơn hủy phiên chờ Admin duyệt và thống kê can thiệp")
public class AdminInterventionController {

    private final AuctionCancelService cancels;
    private final JdbcTemplate jdbc;
    private final OpsFiles files;

    public AdminInterventionController(AuctionCancelService cancels, OpsJdbc opsJdbc, OpsFiles files) {
        this.cancels = cancels;
        this.jdbc = opsJdbc.template();
        this.files = files;
    }

    @Operation(summary = "Số đơn hủy phiên đang chờ và số thao tác của Admin trong tháng (theo nhật ký audit)")
    @GetMapping("/summary")
    public Map<String, Object> summary() {
        long pending = jdbc.queryForObject("select count(*) from ops.auction_cancel_request where status = 'PENDING'", Long.class);
        long month = jdbc.queryForObject("""
                select count(*) from audit.audit_log l
                where l.created_at >= date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh'
                  and exists (select 1 from identity.role_user ru join identity.role r using (role_id)
                              where ru.user_id = l.actor_id and upper(r.role_name) = 'ADMIN')""", Long.class);
        return map("pending_cancellations", pending, "interventions_this_month", month);
    }

    @GetMapping("/auction-cancellations")
    public Map<String, Object> list(@RequestParam(required = false) String status) {
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> rows = (List<Map<String, Object>>) cancels.list(status == null ? "PENDING" : status, null, 1, Ops.MAX_SIZE).get("data");
        List<Map<String, Object>> data = new ArrayList<>();
        rows.forEach(r -> data.add(escalation(r)));
        return map("data", data);
    }

    public record ApproveRequest(String reason, String legal_document, String otp) {
    }

    public record RejectRequest(String reason) {
    }

    @Operation(summary = "Duyệt hủy: hủy phiên, hoàn 100% cọc (reason ghi vào quyết định)")
    @PostMapping("/auction-cancellations/{escalationId}/approve")
    public Map<String, Object> approve(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String escalationId,
                                       @RequestBody(required = false) ApproveRequest body) {
        String note = body == null ? null : body.reason();
        if (body != null && Ops.blankToNull(body.legal_document()) != null) {
            note = (note == null ? "" : note + " | ") + "Văn bản: " + body.legal_document().trim();
        }
        return escalation(cancels.decide(user.userId(), escalationId, true, note));
    }

    @Operation(summary = "Duyệt hủy kèm tệp văn bản pháp lý (multipart: reason, otp, legal_document = ảnh/PDF). "
            + "Tệp được lưu thật, đường dẫn ghi vào quyết định và audit AUCTION_CANCELLED")
    @PostMapping(value = "/auction-cancellations/{escalationId}/approve", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String, Object> approveWithDocument(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String escalationId,
                                                   @RequestPart(name = "reason", required = false) String reason,
                                                   @RequestPart(name = "otp", required = false) String otp,
                                                   @RequestPart(name = "legal_document", required = false) List<MultipartFile> legalDocument) {
        List<Map<String, Object>> documents = files.saveDocuments(legalDocument);
        String note = Ops.blankToNull(reason);
        for (Map<String, Object> d : documents) {
            note = (note == null ? "" : note + " | ") + "Văn bản: " + d.get("name") + " (" + d.get("url") + ")";
        }
        return escalation(cancels.decide(user.userId(), escalationId, true, note, documents));
    }

    @Operation(summary = "Từ chối hủy (bắt buộc lý do); phiên tiếp tục")
    @PostMapping("/auction-cancellations/{escalationId}/reject")
    public Map<String, Object> reject(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String escalationId,
                                      @RequestBody(required = false) RejectRequest body) {
        return escalation(cancels.decide(user.userId(), escalationId, false, body == null ? null : body.reason()));
    }

    private Map<String, Object> escalation(Map<String, Object> r) {
        long auctionId = PublicId.parse(PublicId.AUCTION, (String) r.get("auction_id"));
        Map<String, Object> deposits = jdbc.queryForMap("""
                select coalesce(sum(required_amount) filter (where status = 'LOCKED'), 0) as locked,
                       (select count(distinct user_id) from trading.bid where auction_id = ?) as bidders
                from auction.auction_deposit where auction_id = ?""", auctionId, auctionId);
        @SuppressWarnings("unchecked")
        Map<String, Object> by = (Map<String, Object>) r.get("requested_by");
        @SuppressWarnings("unchecked")
        List<String> evidence = (List<String>) r.get("evidence");
        return map(
                "escalation_id", r.get("request_id"),
                "auction_id", r.get("auction_id"),
                "product_name", r.get("product_name"),
                "requested_by", map("user_id", by.get("user_id"), "full_name", by.get("name"), "position", "AUCTION"),
                "reason_code", "OTHER",
                "reason_detail", r.get("reason"),
                "evidence", evidence.stream().map(url -> map("name", url.substring(url.lastIndexOf('/') + 1), "url", url,
                        "type", url.toLowerCase().endsWith(".pdf") ? "PDF" : "IMAGE", "size_bytes", 0)).toList(),
                "requested_at", r.get("created_at"),
                "status", r.get("status"),
                "auction_status", r.get("auction_status"),
                "reserve_price", r.get("reserve_price"),
                "auction_frozen", false,
                "deposit_refund_total", deposits.get("locked"),
                "bidder_count", deposits.get("bidders"),
                "decided_at", r.get("decided_at"),
                "decision_reason", r.get("decision_note"));
    }
}
