package com.nexus.backend.auth.service;

import com.nexus.backend.auth.dto.request.LoginRequest;
import com.nexus.backend.auth.dto.response.UserResponse;

public interface AuthService {

    /** Kết quả xác thực: user + cặp token để controller ghi vào cookie. */
    record AuthResult(UserResponse user, String accessToken, String refreshToken) {
    }

    /** Đăng nhập bằng email + mật khẩu. Lỗi: 401 sai thông tin, 403 tài khoản bị chặn, 429 sai quá nhiều lần. */
    AuthResult login(LoginRequest request, String clientIp);

    /** Đổi refresh token hợp lệ lấy cặp token mới (xoay vòng: token cũ bị thu hồi). Lỗi: 401. */
    AuthResult refresh(String refreshToken);

    /**
     * Thu hồi refresh token (nếu có) để phiên không thể được gia hạn nữa.
     *
     * @param refreshToken       giá trị cookie refresh_token (có thể null)
     * @param accessAuthenticated request có access token còn hạn hay không
     * @return true nếu người gọi đang có phiên (access token còn hạn hoặc refresh token hợp lệ);
     *         false => controller trả 401 "Not authenticated"
     */
    boolean logout(String refreshToken, boolean accessAuthenticated);

    /** Thông tin phiên hiện tại (kèm permissions) cho GET /me. */
    UserResponse me(Long userId);
}
