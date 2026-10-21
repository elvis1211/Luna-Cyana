package com.nexus.backend.common.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;

/** Bật @Async (dùng để gửi email OTP ở luồng riêng, xem MailService). */
@Configuration
@EnableAsync
public class AsyncConfig {
}
