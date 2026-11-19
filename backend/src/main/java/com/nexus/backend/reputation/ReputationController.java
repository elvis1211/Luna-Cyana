package com.nexus.backend.reputation;

import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/reputation")
public class ReputationController {
    private final ReputationService service;
    public ReputationController(ReputationService service) { this.service = service; }

    @GetMapping("/me")
    @PreAuthorize("hasAnyRole('BUYER','SELLER')")
    @Operation(summary = "Điểm uy tín và lịch sử của chính mình; lọc role BUYER/SELLER tuỳ chọn, page bắt đầu từ 1")
    public ReputationResponse me(@AuthenticationPrincipal AuthenticatedUser user,
                                 @RequestParam(required = false) ReputationRole role,
                                 @RequestParam(defaultValue = "1") int page,
                                 @RequestParam(defaultValue = "20") int size) {
        return service.me(user.userId(), role, page, size);
    }
}
