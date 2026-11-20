package com.nexus.backend.common.util;

import java.util.Locale;

/**
 * ID dạng chuỗi có tiền tố mà FE/API doc dùng (AUC-001, PRD-9102, BID-021, AB-001),
 * còn trong DB vẫn là BIGINT. Ví dụ: format("AUC", 7L) = "AUC-007"; parse("AUC", "AUC-007") = 7.
 */
public final class PublicId {

    public static final String AUCTION = "AUC";
    public static final String PRODUCT = "PRD";
    public static final String BID = "BID";
    public static final String AUTO_BID = "AB";
    public static final String DEPOSIT = "DEP";
    public static final String CATEGORY = "CAT";
    public static final String USER = "USR";
    public static final String ADDRESS = "ADDR";
    /** Hồ sơ ký gửi (task ref_type CONSIGNMENT), SCRUM-552 */
    public static final String CONSIGNMENT = "CSG";

    private PublicId() {
    }

    public static String format(String prefix, Long id) {
        return id == null ? null : String.format(Locale.ROOT, "%s-%03d", prefix, id);
    }

    /** Nhận "AUC-007" hoặc "7"; sai định dạng trả null. */
    public static Long parse(String prefix, String value) {
        if (value == null) {
            return null;
        }
        String s = value.trim();
        String head = prefix + "-";
        if (s.regionMatches(true, 0, head, 0, head.length())) {
            s = s.substring(head.length());
        }
        if (s.isEmpty() || s.length() > 18 || !s.chars().allMatch(Character::isDigit)) {
            return null;
        }
        return Long.parseLong(s);
    }
}
