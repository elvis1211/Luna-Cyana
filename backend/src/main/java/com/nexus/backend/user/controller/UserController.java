package com.nexus.backend.user.controller;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.user.dto.CreateUserRequest;
import com.nexus.backend.user.dto.CreateUserResponse;
import com.nexus.backend.user.service.UserAccountService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint: /api/v1/user — quyền truy cập khai báo ở SecurityConfig. */
@RestController
@RequestMapping("/api/v1/user")
@Tag(name = "User", description = "Quản lý tài khoản người dùng")
public class UserController {
    private final UserAccountService userAccountService;

    public UserController(UserAccountService userAccountService) { this.userAccountService = userAccountService; }

    @PostMapping("/create")
    @Operation(summary = "Admin tạo tài khoản Staff (không cần OTP, đăng nhập được ngay)")
    public ResponseEntity<CreateUserResponse> create(@AuthenticationPrincipal AuthenticatedUser admin,
                                                     @Valid @RequestBody CreateUserRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(userAccountService.createStaff(admin.userId(), request));
    }
}
