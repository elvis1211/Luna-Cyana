package com.nexus.backend.common.security;

/**
 * Principal đặt vào SecurityContext sau khi access token hợp lệ.
 * Lấy trong controller bằng: @AuthenticationPrincipal AuthenticatedUser user
 */
public record AuthenticatedUser(Long userId) {
}
