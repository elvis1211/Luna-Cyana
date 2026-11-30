package com.nexus.backend.staffops.common;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.common.config.StorageProperties;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * Lưu ảnh/video bằng chứng của Staff và người mua (biên bản nhận kho, hàng hoàn, khiếu nại, điều chỉnh tồn kho)
 * vào app.storage.image-dir. Tên file "ops-<uuid>.<ext>" ngẫu nhiên 122 bit nên không đoán được đường dẫn;
 * file được phục vụ như ảnh tĩnh (xem docs/STAFF_BACKEND_GAPS.md: cần kho riêng có kiểm tra quyền khi lên production).
 */
@Component
public class OpsFiles {

    private static final List<String> ALLOWED = List.of("image/jpeg", "image/png", "image/webp", "image/heic",
            "video/mp4", "video/webm", "video/quicktime");

    /** Văn bản / chứng từ (vd. văn bản pháp lý Admin đối chiếu khi duyệt huỷ phiên): ảnh hoặc PDF */
    private static final List<String> DOCUMENTS = List.of("image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf");

    private final StorageProperties storage;

    public OpsFiles(StorageProperties storage) {
        this.storage = storage;
    }

    /** Lưu danh sách file, trả [{name, url, type, size_bytes}]; bỏ qua phần tử null/rỗng */
    public List<Map<String, Object>> save(List<MultipartFile> files) {
        return save(files, ALLOWED);
    }

    /** Lưu văn bản / chứng từ: ảnh hoặc PDF, cùng cách đặt tên và phục vụ như {@link #save(List)} */
    public List<Map<String, Object>> saveDocuments(List<MultipartFile> files) {
        return save(files, DOCUMENTS);
    }

    private List<Map<String, Object>> save(List<MultipartFile> files, List<String> allowed) {
        List<Map<String, Object>> saved = new ArrayList<>();
        if (files == null) {
            return saved;
        }
        for (MultipartFile f : files) {
            if (f == null || f.isEmpty()) {
                continue;
            }
            String type = f.getContentType() == null ? "" : f.getContentType().toLowerCase(Locale.ROOT);
            if (!allowed.contains(type)) {
                throw Ops.badRequest("Unsupported file type: " + type);
            }
            String ext = switch (type) {
                case "image/png" -> "png";
                case "image/webp" -> "webp";
                case "image/heic" -> "heic";
                case "video/mp4" -> "mp4";
                case "video/webm" -> "webm";
                case "video/quicktime" -> "mov";
                case "application/pdf" -> "pdf";
                default -> "jpg";
            };
            String name = "ops-" + UUID.randomUUID() + "." + ext;
            Path dir = Path.of(storage.imageDir()).toAbsolutePath().normalize();
            try (InputStream in = f.getInputStream()) {
                Files.createDirectories(dir);
                Files.copy(in, dir.resolve(name), StandardCopyOption.REPLACE_EXISTING);
            } catch (IOException ex) {
                throw new UncheckedIOException(ex);
            }
            saved.add(map("name", f.getOriginalFilename() == null ? name : f.getOriginalFilename(),
                    "url", storage.imageUrl(name),
                    "type", type.startsWith("video/") ? "VIDEO" : type.equals("application/pdf") ? "DOCUMENT" : "IMAGE",
                    "size_bytes", f.getSize()));
        }
        return saved;
    }
}
