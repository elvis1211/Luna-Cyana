package com.nexus.backend.admin;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.admin.FeeScheduleService.TierInput;
import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.math.BigDecimal;
import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Biểu phí ký gửi (v0.8 mục 5.2, 7.5): phí cố định Online / Premium theo bậc giá trị thẩm định; Admin soạn nháp rồi áp dụng. */
@RestController
@RequestMapping("/api/v1/admin/fee-schedules/consignment")
@Tag(name = "Admin Fee Schedule", description = "Biểu phí ký gửi theo bậc, có phiên bản")
public class AdminFeeScheduleController {

    private final FeeScheduleService service;

    public AdminFeeScheduleController(FeeScheduleService service) {
        this.service = service;
    }

    /** max_value null = trở lên; dải [min_value, max_value) */
    public record TierRequest(@JsonProperty("name") String name, @JsonProperty("min_value") BigDecimal minValue,
                              @JsonProperty("max_value") BigDecimal maxValue, @JsonProperty("online_fee") BigDecimal onlineFee,
                              @JsonProperty("premium_fee") BigDecimal premiumFee, @JsonProperty("note") String note) {
        TierInput input() {
            return new TierInput(name, minValue, maxValue, onlineFee, premiumFee, note);
        }
    }

    public record NoteRequest(String note) {
    }

    @Operation(summary = "Bản nháp, bản đang áp dụng, lịch sử; config_default là mức đang dùng khi chưa áp dụng bản nào")
    @GetMapping
    public Map<String, Object> overview() {
        return service.overview();
    }

    @Operation(summary = "Thêm bậc vào bản nháp (chưa có nháp thì tạo từ bản đang áp dụng / mức cấu hình)")
    @PostMapping("/draft/tiers")
    public Map<String, Object> add(@AuthenticationPrincipal AuthenticatedUser user, @RequestBody TierRequest body) {
        return service.addTier(user.userId(), body.input());
    }

    @PutMapping("/draft/tiers/{tierId}")
    public Map<String, Object> update(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String tierId, @RequestBody TierRequest body) {
        return service.updateTier(user.userId(), tierId, body.input());
    }

    @DeleteMapping("/draft/tiers/{tierId}")
    public Map<String, Object> delete(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String tierId) {
        return service.deleteTier(user.userId(), tierId);
    }

    @Operation(summary = "Áp dụng bản nháp (bắt buộc note): các bậc phải liền nhau từ 0, bậc cuối không có trần; báo giá mới dùng bản này")
    @PostMapping("/draft/publish")
    public Map<String, Object> publish(@AuthenticationPrincipal AuthenticatedUser user, @RequestBody(required = false) NoteRequest body) {
        return service.publish(user.userId(), body == null ? null : body.note());
    }

    @DeleteMapping("/draft")
    public Map<String, Object> discard() {
        return service.discardDraft();
    }
}
