package com.nexus.backend.user.controller;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.user.dto.ProfileResponse;
import com.nexus.backend.user.dto.UpdateProfileRequest;
import com.nexus.backend.user.service.ProfileService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/profile/me")
@Tag(name = "Profile", description = "Hồ sơ người dùng đang đăng nhập")
public class ProfileController {
    private final ProfileService profileService;

    public ProfileController(ProfileService profileService) { this.profileService = profileService; }

    @GetMapping
    @Operation(summary = "Lấy hồ sơ và địa chỉ mặc định của tài khoản hiện tại")
    public ProfileResponse get(@AuthenticationPrincipal AuthenticatedUser user) {
        return profileService.get(user.userId());
    }

    @PutMapping
    @Operation(summary = "Cập nhật thông tin cá nhân (địa chỉ quản lý ở /api/v1/user/addresses)")
    public ProfileResponse update(@AuthenticationPrincipal AuthenticatedUser user,
                                  @Valid @RequestBody UpdateProfileRequest request) {
        return profileService.update(user.userId(), request);
    }
}
