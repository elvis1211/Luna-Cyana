package com.nexus.backend.common.config;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Phục vụ ảnh trong app.storage.image-dir, có kiểm tra quyền với ảnh sản phẩm.
 * Vd: file D:/nexus-images/abc.jpg => http://localhost:5000/images/abc.jpg
 */
@Configuration
@EnableConfigurationProperties(StorageProperties.class)
public class WebConfig implements WebMvcConfigurer {

    private final StorageProperties storage;
    private final ProductImageResourceResolver imageResolver;

    public WebConfig(StorageProperties storage, ProductImageResourceResolver imageResolver) {
        this.storage = storage;
        this.imageResolver = imageResolver;
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        Path dir = Paths.get(storage.imageDir()).toAbsolutePath().normalize();
        try {
            Files.createDirectories(dir); // tự tạo thư mục nếu chưa có
        } catch (IOException e) {
            throw new IllegalStateException("Không tạo được thư mục ảnh: " + dir, e);
        }
        String location = dir.toUri().toString();
        if (!location.endsWith("/")) location += "/"; // Spring bắt buộc location kết thúc bằng "/"

        registry.addResourceHandler(storage.imageUrlPath() + "/**")
                .addResourceLocations(location)
                .setCacheControl(CacheControl.noStore())
                .resourceChain(false)
                .addResolver(imageResolver);
    }
}
