package com.nexus.backend.common.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Bật @Scheduled (dùng cho AuctionCloseScheduler: chốt các phiên đấu giá đã hết giờ). */
@Configuration
@EnableScheduling
public class SchedulingConfig {
}
