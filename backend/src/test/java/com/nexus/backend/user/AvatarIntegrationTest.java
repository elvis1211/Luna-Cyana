package com.nexus.backend.user;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.common.config.StorageProperties;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.user.dto.ProfileResponse;
import com.nexus.backend.user.service.AvatarService;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.annotation.Transactional;

/** Ảnh đại diện Buyer/Seller: nhận đúng ảnh thật, lưu avatar_url, gỡ được; file không phải ảnh bị từ chối. */
@SpringBootTest
@Transactional
class AvatarIntegrationTest {

    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0, 1, 2, 3};

    @Autowired JdbcTemplate jdbc;
    @Autowired AvatarService avatars;
    @Autowired StorageProperties storage;

    private long user() {
        String name = "zq-ava-" + UUID.randomUUID().toString().substring(0, 12);
        return jdbc.queryForObject("insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, true) returning user_id",
                Long.class, name, name + "@example.test");
    }

    @Test
    @DisplayName("Tải ảnh PNG: hồ sơ có avatar_url trỏ tới file avatar-{user}-…; gỡ ảnh thì avatar_url rỗng")
    void uploadAndRemove() throws Exception {
        long id = user();
        ProfileResponse p = avatars.upload(id, new MockMultipartFile("file", "me.png", "image/png", PNG));
        String url = p.avatarUrl();
        assertTrue(url.contains("/avatar-" + id + "-") && url.endsWith(".png"), url);
        Path file = Paths.get(storage.imageDir()).toAbsolutePath().normalize().resolve(url.substring(url.lastIndexOf('/') + 1));
        assertTrue(Files.exists(file));
        try {
            assertNull(avatars.remove(id).avatarUrl());
        } finally {
            Files.deleteIfExists(file); // test chạy trong transaction rollback nên tự dọn file
        }
    }

    @Test
    @DisplayName("File không phải ảnh (vd. HTML đổi đuôi .jpg) bị từ chối 400")
    void rejectsNonImage() {
        long id = user();
        ApiException ex = assertThrows(ApiException.class,
                () -> avatars.upload(id, new MockMultipartFile("file", "x.jpg", "image/jpeg", "<html>hi</html>".getBytes())));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }
}
