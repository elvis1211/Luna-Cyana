package com.nexus.backend.auth.entity;

/** Mục đích của mã OTP (cột identity.otp_code.purpose). */
public enum OtpPurpose {
    /** Xác thực email sau khi đăng ký. */
    REGISTER,
    /** Đặt lại mật khẩu (quên mật khẩu). */
    RESET_PASSWORD
}
