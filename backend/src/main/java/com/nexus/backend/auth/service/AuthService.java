package com.nexus.backend.auth.service;

import com.nexus.backend.auth.dto.request.ForgotPasswordRequest;
import com.nexus.backend.auth.dto.request.LoginRequest;
import com.nexus.backend.auth.dto.request.RegisterRequest;
import com.nexus.backend.auth.dto.request.ResendOtpRequest;
import com.nexus.backend.auth.dto.request.ResetPasswordRequest;
import com.nexus.backend.auth.dto.request.VerifyOtpRequest;
import com.nexus.backend.auth.dto.response.UserResponse;

public interface AuthService {

    /** Kết quả xác thực: user + cặp token để controller ghi vào cookie. */
    record AuthResult(UserResponse user, String accessToken, String refreshToken) {
    }

    /**
     * Đăng ký tài khoản mới: tạo User + Profile và gán role người dùng chọn (BUYER/SELLER, mặc định BUYER) ngay lập tức.
     * Lỗi: 400 dữ liệu sai (mật khẩu xác nhận không khớp, quá 72 byte...), 409 email/username đã tồn tại,
     * 429 gọi quá nhiều lần từ cùng một IP.
     */
    void register(RegisterRequest request, String clientIp);

    /** Xác thực OTP. REGISTER: kích hoạt tài khoản. RESET_PASSWORD: chỉ kiểm tra mã. Lỗi: 400/404/429. */
    void verifyOtp(VerifyOtpRequest request);

    /** Gửi lại OTP đăng ký (cooldown 60s, tối đa 5 lần/24h). Lỗi: 400/404/429. */
    void resendOtp(ResendOtpRequest request, String clientIp);

    /** Gửi OTP đặt lại mật khẩu. Luôn thành công với email hợp lệ (không lộ email có tồn tại hay không). */
    void forgotPassword(ForgotPasswordRequest request, String clientIp);

    /** Đặt mật khẩu mới bằng OTP, đồng thời thu hồi mọi refresh token. Lỗi: 400/404/429. */
    void resetPassword(ResetPasswordRequest request);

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
