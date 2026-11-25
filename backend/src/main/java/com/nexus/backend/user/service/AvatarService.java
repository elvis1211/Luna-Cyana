package com.nexus.backend.user.service;

import com.nexus.backend.auth.repository.ProfileRepository;
import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.common.config.StorageProperties;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.ProductImageRules;
import com.nexus.backend.product.service.impl.ImageType;
import com.nexus.backend.user.dto.ProfileResponse;
import com.nexus.backend.user.entity.Profile;
import com.nexus.backend.user.entity.User;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

/**
 * Ảnh đại diện của Buyer / Seller (identity.profile.avatar_url). File lưu cùng thư mục ảnh với tên do server sinh
 * "avatar-{userId}-{uuid}.{ext}", nên được phục vụ công khai qua /images/** (không phải ảnh sản phẩm).
 * Chỉ nhận JPEG / PNG / WebP theo nội dung file, tối đa bằng giới hạn ảnh sản phẩm (2 MB).
 */
@Service
public class AvatarService {

    private static final Logger log = LoggerFactory.getLogger(AvatarService.class);

    private final ProfileRepository profiles;
    private final UserRepository users;
    private final StorageProperties storage;
    private final ProfileService profileService;

    public AvatarService(ProfileRepository profiles, UserRepository users, StorageProperties storage, ProfileService profileService) {
        this.profiles = profiles;
        this.users = users;
        this.storage = storage;
        this.profileService = profileService;
    }

    @Transactional
    public ProfileResponse upload(long userId, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "file is required");
        }
        if (file.getSize() > ProductImageRules.MAX_FILE_BYTES) {
            throw new ApiException(HttpStatus.valueOf(413), "File too large (max " + (ProductImageRules.MAX_FILE_BYTES / (1024 * 1024)) + " MB)");
        }
        ImageType type;
        try (InputStream in = file.getInputStream()) {
            type = ImageType.detect(in.readNBytes(ImageType.HEADER_BYTES));
        } catch (IOException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Could not read the uploaded file");
        }
        if (type == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid file type (jpg, png or webp only)");
        }

        Path dir = Paths.get(storage.imageDir()).toAbsolutePath().normalize();
        String fileName = "avatar-" + userId + "-" + UUID.randomUUID() + "." + type.extension();
        Path target = dir.resolve(fileName);
        try (InputStream in = file.getInputStream()) {
            Files.createDirectories(dir);
            Files.copy(in, target);
        } catch (IOException ex) {
            log.error("Could not store avatar for user {}", userId, ex);
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not store the avatar");
        }

        Profile profile = profileOf(userId);
        String previous = profile.getAvatarUrl();
        profile.setAvatarUrl(storage.imageUrl(fileName));
        profiles.save(profile);
        // Commit được thì xoá ảnh cũ của chính người dùng; rollback thì xoá ảnh vừa ghi
        afterCompletion(target, previous, userId);
        return profileService.get(userId);
    }

    @Transactional
    public ProfileResponse remove(long userId) {
        Profile profile = profileOf(userId);
        String previous = profile.getAvatarUrl();
        profile.setAvatarUrl(null);
        profiles.save(profile);
        afterCompletion(null, previous, userId);
        return profileService.get(userId);
    }

    private Profile profileOf(long userId) {
        return profiles.findByUser_UserId(userId).orElseGet(() -> {
            User user = users.findById(userId).orElseThrow(() -> ApiException.unauthorized("Not authenticated"));
            Profile created = new Profile();
            created.setUser(user);
            return created;
        });
    }

    private void afterCompletion(Path written, String previousUrl, long userId) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                Path toDelete = status == STATUS_COMMITTED ? ownAvatarFile(previousUrl, userId) : written;
                if (toDelete == null) {
                    return;
                }
                try {
                    Files.deleteIfExists(toDelete);
                } catch (IOException ex) {
                    log.warn("Could not delete avatar file {}", toDelete, ex);
                }
            }
        });
    }

    /** File ảnh cũ chỉ bị xoá khi đúng là ảnh đại diện do server lưu cho người này (không đụng URL ngoài / file khác) */
    private Path ownAvatarFile(String url, long userId) {
        if (url == null) {
            return null;
        }
        String name = url.substring(url.lastIndexOf('/') + 1);
        if (!name.startsWith("avatar-" + userId + "-") || name.contains("..") || name.contains("\\")) {
            return null;
        }
        return Paths.get(storage.imageDir()).toAbsolutePath().normalize().resolve(name);
    }
}
