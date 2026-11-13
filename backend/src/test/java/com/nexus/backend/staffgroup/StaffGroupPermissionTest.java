package com.nexus.backend.staffgroup;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.backend.auction.controller.StaffAuctionController;
import com.nexus.backend.auction.service.StaffAuctionService;
import com.nexus.backend.common.config.SecurityConfig;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.response.PaginationResponse;
import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import com.nexus.backend.common.security.StaffScope;
import com.nexus.backend.staffgroup.controller.AdminStaffController;
import com.nexus.backend.staffgroup.dto.StaffGroupsResponse;
import com.nexus.backend.staffgroup.dto.StaffListResponse;
import com.nexus.backend.staffgroup.service.StaffGroupService;
import com.nexus.backend.user.controller.UserController;
import com.nexus.backend.user.service.UserAccountService;
import jakarta.servlet.http.Cookie;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.core.authority.AuthorityUtils;
import com.nexus.backend.common.config.ProductImageResourceResolver;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Phân quyền theo nhóm Staff (S-01) qua filter chain thật và JWT thật: token mang đúng quyền mà nhóm cấp
 * (theo bảng gán quyền ở V23), code kiểm tra theo quyền chứ không theo tên nhóm.
 */
@WebMvcTest(controllers = {StaffAuctionController.class, AdminStaffController.class, UserController.class})
@Import({SecurityConfig.class, JwtService.class, StaffScope.class, StaffGroupPermissionTest.WebSecurity.class})
@MockitoBean(types = ProductImageResourceResolver.class)
class StaffGroupPermissionTest {

    @EnableWebSecurity
    static class WebSecurity {
    }

    private static final List<String> STAFF_ROLE_PERMISSIONS = List.of("AUTH.LOGIN", "AUTH.LOGOUT", "PROFILE.VIEW");
    private static final List<String> REVIEW_PERMISSIONS = List.of(
            "TASK.VIEW", "TASK.CLAIM", "PRODUCT.REVIEW", "PRODUCT.APPROVE", "PRODUCT.REJECT");
    private static final List<String> AUCTION_PERMISSIONS = List.of(
            "TASK.VIEW", "TASK.CLAIM", "CONSIGNMENT.VIEW", "CONSIGNMENT.PROPOSE", "AUCTION.SETUP", "AUCTION.SCHEDULE",
            "AUCTION.CANCEL", "AUCTION.VIEW", "AUCTION.REVIEW", "AUCTION.APPROVE", "AUCTION.REJECT");
    private static final String GROUPS_BODY = "{\"staff_groups\":[\"REVIEW\",\"SUPPORT\"]}";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtService jwtService;
    @MockitoBean
    private StaffAuctionService staffAuctionService;
    @MockitoBean
    private StaffGroupService staffGroupService;
    @MockitoBean
    private UserAccountService userAccountService;

    private Cookie staffToken(List<String> groups, List<String> groupPermissions) {
        List<String> permissions = new java.util.ArrayList<>(STAFF_ROLE_PERMISSIONS);
        permissions.addAll(groupPermissions);
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE,
                jwtService.createAccessToken(7L, List.of("STAFF"), groups, permissions));
    }

    private Cookie adminToken(List<String> permissions) {
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwtService.createAccessToken(1L, List.of("ADMIN"), permissions));
    }

    @Test
    @DisplayName("AC-04: Staff chỉ thuộc REVIEW gọi approve phiên nhận 403")
    void reviewOnlyCannotApproveAuction() throws Exception {
        Cookie review = staffToken(List.of("REVIEW"), REVIEW_PERMISSIONS);
        mockMvc.perform(post("/api/v1/staff/auctions/10/approve").cookie(review))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("Access denied"));
        mockMvc.perform(get("/api/v1/staff/auctions").cookie(review)).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("AC-04: Staff thuộc AUCTION gọi được approve phiên")
    void auctionGroupCanApproveAuction() throws Exception {
        Cookie auction = staffToken(List.of("AUCTION"), AUCTION_PERMISSIONS);
        mockMvc.perform(post("/api/v1/staff/auctions/10/approve").cookie(auction)).andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/staff/auctions").cookie(auction)).andExpect(status().isOk());
    }

    @Test
    @DisplayName("Staff chỉ có quyền của role STAFF (AUTH.*, PROFILE.*) không còn duyệt được phiên")
    void staffRoleAloneHasNoBusinessPermission() throws Exception {
        Cookie noGroup = staffToken(List.of(), List.of());
        mockMvc.perform(post("/api/v1/staff/auctions/10/approve").cookie(noGroup)).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Admin Staff API: Staff 403 (kể cả khi có quyền nhóm), Admin cần STAFF_GROUP.MANAGE")
    void adminStaffApiRequiresStaffGroupManage() throws Exception {
        when(staffGroupService.list(any(), any(), any(), any()))
                .thenReturn(new StaffListResponse(List.of(), PaginationResponse.of(1, 20, 0)));
        Cookie staff = staffToken(List.of("AUCTION"), AUCTION_PERMISSIONS);
        mockMvc.perform(get("/api/v1/admin/staff").cookie(staff)).andExpect(status().isForbidden());

        // @PreAuthorize (EnableMethodSecurity): role ADMIN mà thiếu STAFF_GROUP.MANAGE vẫn 403
        mockMvc.perform(get("/api/v1/admin/staff").cookie(adminToken(List.of("USER.CREATE"))))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/v1/admin/staff/USR-7/groups").cookie(adminToken(List.of("USER.CREATE")))
                .contentType(MediaType.APPLICATION_JSON).content(GROUPS_BODY)).andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/admin/staff").param("group", "REVIEW").cookie(adminToken(List.of("STAFF_GROUP.MANAGE"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.page").value(1));
    }

    @Test
    @DisplayName("PUT groups: Admin thay toàn bộ nhóm, nhận USR-7 hoặc 7; lỗi từ service giữ nguyên status")
    void setGroups() throws Exception {
        when(staffGroupService.setGroups(eq(1L), eq(7L), any()))
                .thenReturn(new StaffGroupsResponse("USR-007", List.of("REVIEW", "SUPPORT"), 0));
        Cookie admin = adminToken(List.of("STAFF_GROUP.MANAGE"));
        mockMvc.perform(put("/api/v1/admin/staff/USR-7/groups").cookie(admin)
                        .contentType(MediaType.APPLICATION_JSON).content(GROUPS_BODY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.staff_groups[1]").value("SUPPORT"))
                .andExpect(jsonPath("$.released_tasks").value(0));
        verify(staffGroupService).setGroups(1L, 7L, List.of("REVIEW", "SUPPORT"));

        when(staffGroupService.setGroups(anyLong(), eq(8L), any()))
                .thenThrow(new ApiException(HttpStatus.NOT_FOUND, "User not found or not a STAFF"));
        mockMvc.perform(put("/api/v1/admin/staff/8/groups").cookie(admin)
                        .contentType(MediaType.APPLICATION_JSON).content(GROUPS_BODY))
                .andExpect(status().isNotFound());
        mockMvc.perform(put("/api/v1/admin/staff/abc/groups").cookie(admin)
                        .contentType(MediaType.APPLICATION_JSON).content(GROUPS_BODY))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("AC-05: tạo Staff sai nhóm trả 400 Invalid staff group")
    void createStaffWithInvalidGroup() throws Exception {
        when(userAccountService.createStaff(any(), any()))
                .thenThrow(new ApiException(HttpStatus.BAD_REQUEST, StaffGroupService.INVALID_STAFF_GROUP));
        String body = """
                {"user_name":"staff01","user_mail":"staff01@gmail.com","password":"Abc@1234","confirm_password":"Abc@1234",
                 "phone_number":"0901234567","gender":"MALE","date_of_birth":"2000-01-01","staff_groups":["HR"]}
                """;
        mockMvc.perform(post("/api/v1/user/create").cookie(adminToken(List.of("USER.CREATE")))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Invalid staff group"));
    }

    @Test
    @DisplayName("StaffScope: chỉ authority <CODE>:ALL mới là phạm vi ALL")
    void staffScope() {
        var assigned = new UsernamePasswordAuthenticationToken("u", null,
                AuthorityUtils.createAuthorityList("TASK.VIEW"));
        var all = new UsernamePasswordAuthenticationToken("u", null,
                AuthorityUtils.createAuthorityList("TASK.VIEW", StaffScope.allAuthority("TASK.VIEW")));
        assertFalse(StaffScope.hasAllScope(assigned, "TASK.VIEW"));
        assertTrue(StaffScope.hasAllScope(all, "TASK.VIEW"));
        assertFalse(StaffScope.hasAllScope(all, "TASK.CLAIM"));
        assertFalse(StaffScope.hasAllScope(null, "TASK.VIEW"));
    }
}
