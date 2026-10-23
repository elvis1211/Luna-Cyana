package com.nexus.backend.product.service.impl;

/**
 * Định dạng ảnh được phép upload (khớp PHOTO_ACCEPT ở frontend: jpg, png, webp, tiff).
 * Nhận diện theo NỘI DUNG file (magic bytes), không tin tên file / Content-Type do client gửi,
 * để không ai upload được HTML/SVG/script đội lốt đuôi .jpg rồi bị phục vụ lại qua /images/**.
 */
enum ImageType {
    JPEG("jpg"),
    PNG("png"),
    WEBP("webp"),
    TIFF("tif");

    /** Số byte đầu file cần đọc để nhận diện. */
    static final int HEADER_BYTES = 12;

    private final String extension;

    ImageType(String extension) {
        this.extension = extension;
    }

    /** Đuôi file dùng khi lưu (do server quyết định, không lấy từ tên file của client). */
    String extension() {
        return extension;
    }

    /** Trả về null nếu không phải định dạng được hỗ trợ. */
    static ImageType detect(byte[] h) {
        if (h == null) {
            return null;
        }
        if (h.length >= 3 && (h[0] & 0xFF) == 0xFF && (h[1] & 0xFF) == 0xD8 && (h[2] & 0xFF) == 0xFF) {
            return JPEG;
        }
        if (h.length >= 8 && (h[0] & 0xFF) == 0x89 && h[1] == 'P' && h[2] == 'N' && h[3] == 'G'
                && h[4] == 0x0D && h[5] == 0x0A && h[6] == 0x1A && h[7] == 0x0A) {
            return PNG;
        }
        // WebP: "RIFF" <4 byte kích thước> "WEBP"
        if (h.length >= 12 && h[0] == 'R' && h[1] == 'I' && h[2] == 'F' && h[3] == 'F'
                && h[8] == 'W' && h[9] == 'E' && h[10] == 'B' && h[11] == 'P') {
            return WEBP;
        }
        // TIFF little-endian "II*\0" hoặc big-endian "MM\0*"
        if (h.length >= 4 && ((h[0] == 'I' && h[1] == 'I' && h[2] == 0x2A && h[3] == 0x00)
                || (h[0] == 'M' && h[1] == 'M' && h[2] == 0x00 && h[3] == 0x2A))) {
            return TIFF;
        }
        return null;
    }
}
