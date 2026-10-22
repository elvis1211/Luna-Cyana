package com.nexus.backend.common.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Cấu hình lưu/đọc ảnh, đọc từ app.storage.* trong application.yml.
 *
 * @param imageDir      thư mục trên máy chứa file ảnh (đường dẫn tuyệt đối hoặc tương đối so với thư mục chạy backend)
 * @param imageUrlPath  tiền tố URL để truy cập ảnh, vd "/images" => http://localhost:5000/images/abc.jpg
 * @param publicBaseUrl domain/cổng công khai của backend, dùng để ghép URL ảnh đầy đủ
 */
@ConfigurationProperties(prefix = "app.storage")
public record StorageProperties(String imageDir, String imageUrlPath, String publicBaseUrl) {

    public StorageProperties {
        if (imageDir == null || imageDir.isBlank()) imageDir = "./uploads/images";
        if (imageUrlPath == null || imageUrlPath.isBlank()) imageUrlPath = "/images";
        if (!imageUrlPath.startsWith("/")) imageUrlPath = "/" + imageUrlPath;
        if (imageUrlPath.endsWith("/")) imageUrlPath = imageUrlPath.substring(0, imageUrlPath.length() - 1);
        if (publicBaseUrl == null || publicBaseUrl.isBlank()) publicBaseUrl = "http://localhost:5000";
        if (publicBaseUrl.endsWith("/")) publicBaseUrl = publicBaseUrl.substring(0, publicBaseUrl.length() - 1);
    }

    /** Ghép URL đầy đủ từ tên file, vd "abc.jpg" => "http://localhost:5000/images/abc.jpg". */
    public String imageUrl(String fileName) {
        return publicBaseUrl + imageUrlPath + "/" + fileName;
    }
}
