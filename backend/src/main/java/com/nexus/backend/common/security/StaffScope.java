package com.nexus.backend.common.security;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/**
 * Phạm vi của quyền (S-01): ASSIGNED hoặc ALL. Token chỉ ghi phạm vi ALL, dưới dạng authority "<CODE>:ALL"
 * (vd: TASK.VIEW:ALL); có quyền mà không có ":ALL" nghĩa là ASSIGNED — chỉ task OPEN của nhóm mình và task giao cho mình.
 * Kiểm tra theo quyền, không theo tên nhóm.
 *
 * Dùng trong code: {@code StaffScope.hasAllScope(authentication, "TASK.VIEW")};
 * trong @PreAuthorize: {@code @PreAuthorize("@staffScope.hasAllScope('TASK.VIEW')")}.
 */
@Component("staffScope")
public class StaffScope {

    public static final String ASSIGNED = "ASSIGNED";
    public static final String ALL = "ALL";
    public static final String ALL_SUFFIX = ":" + ALL;

    /** Authority ghi vào token cho quyền có phạm vi ALL. */
    public static String allAuthority(String permissionCode) {
        return permissionCode + ALL_SUFFIX;
    }

    /** true nếu user có quyền permissionCode với phạm vi ALL. */
    public static boolean hasAllScope(Authentication authentication, String permissionCode) {
        if (authentication == null || !authentication.isAuthenticated() || permissionCode == null) {
            return false;
        }
        String expected = allAuthority(permissionCode);
        for (GrantedAuthority authority : authentication.getAuthorities()) {
            if (expected.equals(authority.getAuthority())) {
                return true;
            }
        }
        return false;
    }

    /** Bản dùng cho SpEL, đọc Authentication của request hiện tại. */
    public boolean hasAllScope(String permissionCode) {
        return hasAllScope(SecurityContextHolder.getContext().getAuthentication(), permissionCode);
    }
}
