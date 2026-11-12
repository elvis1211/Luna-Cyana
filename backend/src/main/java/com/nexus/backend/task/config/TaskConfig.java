package com.nexus.backend.task.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

/** Bật đọc cấu hình app.task.* (S-03). */
@Configuration
@EnableConfigurationProperties(TaskLeaseProperties.class)
public class TaskConfig {
}
