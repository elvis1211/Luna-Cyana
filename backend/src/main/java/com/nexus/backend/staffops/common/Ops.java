package com.nexus.backend.staffops.common;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;

/**
 * Tiện ích dùng chung cho API Staff của SCRUM-553..558: mã công khai, phân trang, thời gian giờ Việt Nam.
 * Mã công khai theo kiểu PublicId (CSG-042): DB vẫn là BIGINT.
 */
public final class Ops {

    public static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

    public static final String CONSIGNMENT = PublicId.CONSIGNMENT;
    public static final String PROPOSAL = "PRP";
    public static final String SESSION = "SES";
    public static final String INBOUND = "INB";
    public static final String OUTBOUND = "OUT";
    public static final String COMPLAINT = "CMP";
    public static final String PAYOUT = "PAY";
    public static final String ADJUSTMENT = "ADJ";
    public static final String INCIDENT = "INC";
    public static final String REFUND = "RFD";
    public static final String NOTIFICATION = "NTF";
    public static final String ORDER = "ORD";
    public static final String ITEM = "ITM";

    public static final int DEFAULT_SIZE = 20;
    public static final int MAX_SIZE = 100;

    private Ops() {
    }

    public static String id(String prefix, Long value) {
        return PublicId.format(prefix, value);
    }

    /** "CSG-042" hoặc "42" → 42; sai định dạng → 404 (không lộ là định dạng sai hay không tồn tại) */
    public static long parse(String prefix, String value) {
        Long parsed = PublicId.parse(prefix, value);
        if (parsed == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Not found");
        }
        return parsed;
    }

    public static OffsetDateTime now() {
        return OffsetDateTime.now(ZoneOffset.UTC);
    }

    /**
     * Khoảng thời gian từ bây giờ tới cùng giờ sau {@code days} ngày làm việc (bỏ Thứ Bảy, Chủ Nhật; giờ Việt Nam).
     * MVP chưa có lịch nghỉ lễ nên chỉ bỏ cuối tuần.
     */
    public static java.time.Duration workingDays(int days) {
        java.time.ZonedDateTime start = java.time.ZonedDateTime.now(VN);
        java.time.ZonedDateTime due = start;
        int added = 0;
        while (added < days) {
            due = due.plusDays(1);
            java.time.DayOfWeek d = due.getDayOfWeek();
            if (d != java.time.DayOfWeek.SATURDAY && d != java.time.DayOfWeek.SUNDAY) {
                added++;
            }
        }
        return java.time.Duration.between(start, due);
    }

    /** Đầu ngày hôm nay theo giờ Việt Nam */
    public static OffsetDateTime startOfTodayVn() {
        return OffsetDateTime.now(VN).toLocalDate().atStartOfDay(VN).toOffsetDateTime();
    }

    public static int page(Integer page) {
        int p = page == null ? 1 : page;
        if (p < 1) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid pagination");
        }
        return p;
    }

    public static int size(Integer size) {
        int s = size == null ? DEFAULT_SIZE : size;
        if (s < 1 || s > MAX_SIZE) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid pagination");
        }
        return s;
    }

    public static Map<String, Object> pagination(int page, int size, long total) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("page", page);
        m.put("size", size);
        m.put("total_items", total);
        m.put("total_pages", Math.max(1, (total + size - 1) / size));
        return m;
    }

    /** Cắt một trang từ danh sách đã lọc */
    public static <T> List<T> slice(List<T> rows, int page, int size) {
        int from = Math.min(rows.size(), (page - 1) * size);
        return rows.subList(from, Math.min(rows.size(), from + size));
    }

    public static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    public static String upper(String value) {
        String v = blankToNull(value);
        return v == null ? null : v.toUpperCase(Locale.ROOT);
    }

    /** Giá trị phải nằm trong danh sách cho phép; null được bỏ qua */
    public static String oneOf(String value, String field, List<String> allowed) {
        String v = upper(value);
        if (v != null && !allowed.contains(v)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid " + field);
        }
        return v;
    }

    public static String required(String value, String field) {
        String v = blankToNull(value);
        if (v == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, field + " is required");
        }
        return v;
    }

    public static BigDecimal money(BigDecimal value) {
        return value == null ? null : value.setScale(0, RoundingMode.HALF_UP);
    }

    /** Từ khoá tìm kiếm (không phân biệt hoa thường) */
    public static boolean matches(String keyword, String... fields) {
        if (keyword == null) {
            return true;
        }
        String k = keyword.toLowerCase(Locale.ROOT);
        for (String f : fields) {
            if (f != null && f.toLowerCase(Locale.ROOT).contains(k)) {
                return true;
            }
        }
        return false;
    }

    public static boolean isAdmin(Authentication authentication) {
        return authentication != null && authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }

    /** "0912345678" → "0912***678" */
    public static String maskPhone(String phone) {
        if (phone == null || phone.length() < 7) {
            return phone;
        }
        return phone.substring(0, 4) + "***" + phone.substring(phone.length() - 3);
    }

    public static Map<String, Object> map(Object... keyValues) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i + 1 < keyValues.length; i += 2) {
            m.put((String) keyValues[i], keyValues[i + 1]);
        }
        return m;
    }

    public static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "Not found");
    }

    public static ApiException conflict(String message) {
        return new ApiException(HttpStatus.CONFLICT, message);
    }

    public static ApiException badRequest(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, message);
    }
}
