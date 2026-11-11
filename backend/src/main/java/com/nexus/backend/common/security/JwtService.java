package com.nexus.backend.common.security;

import com.nexus.backend.common.config.AuthProperties;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.Collection;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.stereotype.Service;

/**
 * Tạo và kiểm tra JWT. Có 2 loại token, phân biệt bằng claim "token_type"
 * để không thể dùng refresh token thay cho access token (và ngược lại).
 */
@Service
public class JwtService {

    public static final String CLAIM_TOKEN_TYPE = "token_type";
    public static final String TYPE_ACCESS = "access";
    public static final String TYPE_REFRESH = "refresh";
    public static final String CLAIM_ROLES = "roles";
    public static final String CLAIM_PERMISSIONS = "permissions";
    public static final String CLAIM_STAFF_GROUPS = "staff_groups";

    /** Token vừa phát hành kèm thời điểm hết hạn (để lưu vào identity.refresh_token). */
    public record IssuedToken(String value, Instant expiresAt) {
    }

    private final JwtEncoder encoder;
    private final JwtDecoder decoder;
    private final AuthProperties props;

    public JwtService(JwtEncoder encoder, JwtDecoder decoder, AuthProperties props) {
        this.encoder = encoder;
        this.decoder = decoder;
        this.props = props;
    }

    /** Access token không có nhóm Staff (Buyer/Seller/Admin, và test). */
    public String createAccessToken(Long userId, Collection<String> roles, Collection<String> permissions) {
        return createAccessToken(userId, roles, List.of(), permissions);
    }

    /**
     * Access token chứa roles + staff_groups + permissions để mỗi request không phải truy vấn DB.
     * permissions gồm cả authority "<CODE>:ALL" cho quyền phạm vi ALL (xem StaffScope).
     * Đổi nhóm chỉ có hiệu lực khi token được cấp lại.
     */
    public String createAccessToken(Long userId, Collection<String> roles, Collection<String> staffGroups,
                                    Collection<String> permissions) {
        Instant now = Instant.now();
        JwtClaimsSet claims = baseClaims(userId, now, props.jwt().accessTokenTtl().getSeconds())
                .claim(CLAIM_TOKEN_TYPE, TYPE_ACCESS)
                .claim(CLAIM_ROLES, List.copyOf(roles))
                .claim(CLAIM_STAFF_GROUPS, List.copyOf(staffGroups))
                .claim(CLAIM_PERMISSIONS, List.copyOf(permissions))
                .build();
        return encode(claims);
    }

    /** Refresh token chỉ chứa định danh; "jti" ngẫu nhiên làm mỗi token là duy nhất. */
    public IssuedToken createRefreshToken(Long userId) {
        Instant now = Instant.now();
        JwtClaimsSet claims = baseClaims(userId, now, props.jwt().refreshTokenTtl().getSeconds())
                .claim(CLAIM_TOKEN_TYPE, TYPE_REFRESH)
                .build();
        return new IssuedToken(encode(claims), claims.getExpiresAt());
    }

    /**
     * Kiểm tra chữ ký, hạn dùng, issuer và loại token.
     * Trả Optional.empty() nếu token sai/hết hạn/không đúng loại (không ném lỗi).
     */
    public Optional<Jwt> parse(String token, String expectedType) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        try {
            Jwt jwt = decoder.decode(token);
            if (!expectedType.equals(jwt.getClaimAsString(CLAIM_TOKEN_TYPE))) {
                return Optional.empty();
            }
            return Optional.of(jwt);
        } catch (JwtException ex) {
            return Optional.empty();
        }
    }

    /** SHA-256 dạng hex (64 ký tự) — giá trị lưu ở cột token_hash, không lưu token gốc. */
    public static String sha256Hex(String token) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is not available", ex);
        }
    }

    private JwtClaimsSet.Builder baseClaims(Long userId, Instant now, long ttlSeconds) {
        return JwtClaimsSet.builder()
                .issuer(props.jwt().issuer())
                .subject(String.valueOf(userId))
                .id(UUID.randomUUID().toString())
                .issuedAt(now)
                .expiresAt(now.plusSeconds(ttlSeconds));
    }

    private String encode(JwtClaimsSet claims) {
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }
}
