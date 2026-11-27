package com.nexus.backend.admin;

import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** Persisted template registry. Event delivery is separate from registry publication. */
@RestController
@RequestMapping("/api/v1/admin/notification-templates")
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin Notification Templates")
public class NotificationTemplateController {
    private final NotificationTemplateService service;

    public NotificationTemplateController(NotificationTemplateService service) { this.service = service; }

    @GetMapping public Map<String, Object> list() { return service.list(); }

    @PutMapping("/{key}")
    public Map<String, Object> publish(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String key,
                                       @RequestBody NotificationTemplateService.Update update) {
        return service.publish(user.userId(), key, update);
    }

    @PostMapping("/{key}/test")
    public Map<String, Object> test(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String key,
                                    @RequestBody NotificationTemplateService.Update draft) {
        return service.sendTest(user.userId(), key, draft);
    }
}
