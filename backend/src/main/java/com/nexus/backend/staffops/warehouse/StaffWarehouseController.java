package com.nexus.backend.staffops.warehouse;

import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Kho & vận hành của nhóm OPERATIONS (SCRUM-555). Quyền INBOUND.* / OUTBOUND.* / INVENTORY.ADJUST theo nhóm. */
@RestController
@RequestMapping("/api/v1/staff/warehouse")
@Tag(name = "Staff Warehouse", description = "Nhập kho, xuất kho, hàng hoàn, điều chỉnh giá trị hiện vật")
public class StaffWarehouseController {

    private final StaffWarehouseService service;
    private final WarehouseMapService slots;

    public StaffWarehouseController(StaffWarehouseService service, WarehouseMapService slots) {
        this.service = service;
        this.slots = slots;
    }

    // ------------------------------------------------------------------ sơ đồ kho

    @Operation(summary = "Sơ đồ kho: dãy > kệ > tầng > ô, kiện đang nằm ở từng ô và kiện chưa xếp ô (đồ nặng để dưới, đồ nhẹ để trên)")
    @GetMapping("/map")
    @PreAuthorize("hasAuthority('INBOUND.VIEW')")
    public Map<String, Object> warehouseMap(@RequestParam(name = "warehouse_id", required = false) Long warehouseId) {
        return slots.layout(warehouseId);
    }

    @Operation(summary = "Xếp hoặc chuyển kiện vào một ô; từ chối nếu kiện nặng hơn sức chịu tải của ô")
    @PostMapping("/map/assign")
    @PreAuthorize("hasAuthority('INBOUND.RECEIVE')")
    public Map<String, Object> assignSlot(@AuthenticationPrincipal AuthenticatedUser user, @RequestBody Map<String, String> body) {
        return slots.assign(user.userId(), body.get("inbound_id"), body.get("slot_code"));
    }

    @GetMapping("/dashboard")
    @PreAuthorize("hasAuthority('INBOUND.VIEW')")
    public Map<String, Object> dashboard(@RequestParam(required = false) String q, @RequestParam(required = false) Integer page,
                                         @RequestParam(required = false) Integer size) {
        return service.dashboard(q, page, size);
    }

    // ------------------------------------------------------------------ nhập kho

    @GetMapping("/inbound-orders")
    @PreAuthorize("hasAuthority('INBOUND.VIEW')")
    public Map<String, Object> inbound(@RequestParam(required = false) String status, @RequestParam(required = false) String q,
                                       @RequestParam(required = false) String method, @RequestParam(required = false) String range,
                                       @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return service.inboundList(status, q, method, range, page, size);
    }

    @GetMapping("/inbound-orders/{orderId}/receive")
    @PreAuthorize("hasAuthority('INBOUND.VIEW')")
    public Map<String, Object> receiveDetail(@PathVariable String orderId) {
        return service.receiveDetail(orderId);
    }

    @Operation(summary = "Nhận kiện (multipart): cân, niêm phong, vị trí, 4 ảnh photo_front|photo_seal|photo_back|photo_item. Phải giữ task INBOUND_RECEIVE")
    @PostMapping(value = "/inbound-orders/{orderId}/receive", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('INBOUND.RECEIVE')")
    public Map<String, Object> receive(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId,
                                       @RequestParam(name = "measured_weight_kg", required = false) BigDecimal measuredWeight,
                                       @RequestParam(name = "box_intact", required = false) Boolean boxIntact,
                                       @RequestParam(name = "seal_intact", required = false) Boolean sealIntact,
                                       @RequestParam(name = "location_id", required = false) String locationId,
                                       @RequestParam(required = false) String note,
                                       @RequestPart(name = "photo_front", required = false) MultipartFile front,
                                       @RequestPart(name = "photo_seal", required = false) MultipartFile seal,
                                       @RequestPart(name = "photo_back", required = false) MultipartFile back,
                                       @RequestPart(name = "photo_item", required = false) MultipartFile item,
                                       @RequestParam(name = "wrong_product", required = false) Boolean wrongProduct,
                                       @RequestParam(name = "missing_accessories", required = false) Boolean missingAccessories,
                                       @RequestParam(name = "undisclosed_damage", required = false) Boolean undisclosedDamage,
                                       @RequestParam(name = "suspected_counterfeit", required = false) Boolean suspectedCounterfeit) {
        java.util.Map<String, MultipartFile> photos = new java.util.HashMap<>();
        photos.put("photo_front", front);
        photos.put("photo_seal", seal);
        photos.put("photo_back", back);
        photos.put("photo_item", item);
        java.util.Map<String, Boolean> checklist = new java.util.HashMap<>();
        checklist.put("wrong_product", wrongProduct);
        checklist.put("missing_accessories", missingAccessories);
        checklist.put("undisclosed_damage", undisclosedDamage);
        checklist.put("suspected_counterfeit", suspectedCounterfeit);
        return service.receive(user.userId(), orderId, measuredWeight, boxIntact, sealIntact, locationId, note, photos, checklist);
    }

    @Operation(summary = "GHN demo: ghi nhận GHN đã lấy hàng và giao kiện ký gửi tới kho (chưa có webhook GHN)")
    @PostMapping("/inbound-orders/{orderId}/ghn-demo/arrived")
    @PreAuthorize("hasAuthority('INBOUND.RECEIVE')")
    public Map<String, Object> ghnDemoArrived(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId) {
        return service.ghnDemoArrived(user.userId(), orderId);
    }

    public record IssueRequest(String type, String reason, BigDecimal measured_weight_kg) {
    }

    @PostMapping("/inbound-orders/{orderId}/issue")
    @PreAuthorize("hasAuthority('INBOUND.RECEIVE')")
    public Map<String, Object> issue(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId,
                                     @RequestBody IssueRequest body) {
        return service.reportIssue(user.userId(), orderId, body.type(), body.reason(), body.measured_weight_kg());
    }

    // ------------------------------------------------------------------ trả hàng Premium về Seller

    @io.swagger.v3.oas.annotations.Operation(summary = "Phiếu trả hàng ký gửi về Seller (status: PENDING, HANDED_OVER, DELIVERED, RECEIVED)")
    @GetMapping("/consignment-returns")
    @PreAuthorize("hasAuthority('OUTBOUND.VIEW')")
    public Map<String, Object> consignmentReturns(@RequestParam(required = false) String status) {
        return service.consignmentReturns(status);
    }

    public record ReturnHandover(String tracking_code, String note) {
    }

    @io.swagger.v3.oas.annotations.Operation(summary = "Bàn giao hàng trả về Seller cho GHN (phải giữ task CONSIGNMENT_RETURN): hệ thống tạo vận đơn GHN tới địa chỉ mặc định của Seller; Seller chịu phí ship")
    @PostMapping("/consignment-returns/{returnId}/handover")
    @PreAuthorize("hasAuthority('OUTBOUND.DISPATCH')")
    public Map<String, Object> handOverReturn(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String returnId,
                                              @RequestBody(required = false) ReturnHandover body) {
        return service.handOverReturn(user.userId(), returnId, body == null ? null : body.tracking_code(), body == null ? null : body.note());
    }

    @io.swagger.v3.oas.annotations.Operation(summary = "GHN demo: GHN đã giao hàng trả về tới Seller (HANDED_OVER -> DELIVERED)")
    @PostMapping("/consignment-returns/{returnId}/ghn-demo/delivered")
    @PreAuthorize("hasAuthority('OUTBOUND.DISPATCH')")
    public Map<String, Object> ghnDemoReturnDelivered(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String returnId) {
        return service.ghnDemoReturnDelivered(user.userId(), returnId);
    }

    // ------------------------------------------------------------------ xuất kho

    @GetMapping("/outbound-orders")
    @PreAuthorize("hasAuthority('OUTBOUND.VIEW')")
    public Map<String, Object> outbound(@RequestParam(required = false) String status, @RequestParam(required = false) String carrier,
                                        @RequestParam(required = false) String q, @RequestParam(required = false) Integer page,
                                        @RequestParam(required = false) Integer size) {
        return service.outboundList(status, carrier, q, page, size);
    }

    public record HandoverRequest(List<String> order_ids) {
    }

    @PostMapping("/outbound-orders/handover")
    @PreAuthorize("hasAuthority('OUTBOUND.DISPATCH')")
    public Map<String, Object> handover(@AuthenticationPrincipal AuthenticatedUser user, @RequestBody HandoverRequest body) {
        return service.handover(user.userId(), body.order_ids());
    }

    @Operation(summary = "GHN demo: ghi nhận GHN đã giao thành công kiện đơn thắng đấu giá đã bàn giao (đơn chuyển DELIVERED)")
    @PostMapping("/outbound-orders/{orderId}/ghn-demo/delivered")
    @PreAuthorize("hasAuthority('OUTBOUND.DISPATCH')")
    public Map<String, Object> outboundDelivered(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId) {
        return service.outboundDelivered(user.userId(), orderId);
    }

    // ------------------------------------------------------------------ hàng hoàn

    @GetMapping("/returns")
    @PreAuthorize("hasAuthority('INBOUND.VIEW')")
    public Map<String, Object> returns(@RequestParam(required = false) String stage, @RequestParam(required = false) String transit,
                                       @RequestParam(required = false) Boolean premium, @RequestParam(required = false) String q,
                                       @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return service.returnList(stage, transit, premium, q, page, size);
    }

    @PostMapping("/returns/{returnId}/arrive")
    @PreAuthorize("hasAuthority('INBOUND.RECEIVE')")
    public Map<String, Object> arrive(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String returnId) {
        return service.returnArrived(user.userId(), returnId);
    }

    public record TagRequest(String tag_code) {
    }

    @PostMapping("/returns/{returnId}/verify-tag")
    @PreAuthorize("hasAuthority('INBOUND.RECEIVE')")
    public Map<String, Object> verifyTag(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String returnId,
                                         @RequestBody TagRequest body) {
        return service.verifyTag(user.userId(), returnId, body.tag_code());
    }

    @PostMapping(value = "/returns/{returnId}/accept", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('INBOUND.RECEIVE')")
    public Map<String, Object> accept(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String returnId,
                                      @RequestParam(required = false) String resolution,
                                      @RequestParam(name = "packaging_ok", required = false) Boolean packagingOk,
                                      @RequestParam(name = "tag_code", required = false) String tagCode,
                                      @RequestParam(name = "wear_matches_original", required = false) Boolean wearMatches,
                                      @RequestParam(required = false) String note,
                                      @RequestPart(name = "video", required = false) MultipartFile video,
                                      @RequestPart(name = "photos", required = false) List<MultipartFile> photos) {
        return service.returnAccept(user.userId(), returnId, resolution, packagingOk, tagCode, wearMatches, note, video, photos);
    }

    @PostMapping(value = "/returns/{returnId}/flag", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('INBOUND.RECEIVE')")
    public Map<String, Object> flag(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String returnId,
                                    @RequestParam(required = false) String reason,
                                    @RequestParam(name = "tag_code", required = false) String tagCode,
                                    @RequestPart(name = "video", required = false) MultipartFile video,
                                    @RequestPart(name = "photos", required = false) List<MultipartFile> photos) {
        return service.returnFlag(user.userId(), returnId, reason, tagCode, video, photos);
    }

    // ------------------------------------------------------------------ hiện vật & điều chỉnh

    @GetMapping("/vault-items")
    @PreAuthorize("hasAuthority('INBOUND.VIEW')")
    public List<Map<String, Object>> vaultItems() {
        return service.vaultItemList();
    }

    @GetMapping("/adjustments")
    @PreAuthorize("hasAuthority('INVENTORY.ADJUST')")
    public Map<String, Object> adjustments(@AuthenticationPrincipal AuthenticatedUser user, @RequestParam(required = false) String status,
                                           @RequestParam(required = false) String keyword, @RequestParam(required = false) Integer page,
                                           @RequestParam(required = false) Integer size) {
        return service.adjustmentList(user.userId(), status, keyword, page, size);
    }

    @Operation(summary = "Điều chỉnh giá trị hiện vật (multipart, bắt buộc evidence): có hiệu lực ngay, audit INVENTORY_ADJUSTED")
    @PostMapping(value = "/adjustments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('INVENTORY.ADJUST')")
    public Map<String, Object> createAdjustment(@AuthenticationPrincipal AuthenticatedUser user,
                                                @RequestParam(name = "item_id", required = false) String itemId,
                                                @RequestParam(required = false) String type,
                                                @RequestParam(required = false) BigDecimal amount,
                                                @RequestParam(required = false) String direction,
                                                @RequestParam(required = false) String reason,
                                                @RequestPart(name = "evidence", required = false) List<MultipartFile> evidence) {
        return service.createAdjustment(user.userId(), itemId, type, amount, direction, reason, evidence);
    }

    @Operation(summary = "Không còn bước duyệt (Đặc tả v0.7 bỏ duyệt kép): luôn 409")
    @PostMapping("/adjustments/{adjustmentId}/approve")
    @PreAuthorize("hasAuthority('INVENTORY.ADJUST')")
    public Map<String, Object> approve(@PathVariable String adjustmentId) {
        return service.noApprovalStep();
    }

    @PostMapping("/adjustments/{adjustmentId}/reject")
    @PreAuthorize("hasAuthority('INVENTORY.ADJUST')")
    public Map<String, Object> reject(@PathVariable String adjustmentId) {
        return service.noApprovalStep();
    }
}
