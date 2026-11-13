package com.nexus.backend.user;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.backend.common.config.SecurityConfig;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import com.nexus.backend.user.controller.UserController;
import com.nexus.backend.user.dto.CreateUserResponse;
import com.nexus.backend.user.service.UserAccountService;
import jakarta.servlet.http.Cookie;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import com.nexus.backend.common.config.ProductImageResourceResolver;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * Kiểm tra rule trong SecurityConfig qua filter chain thật và JWT thật trong cookie.
 * Đường dẫn staff/admin chưa có controller: qua được security thì 404, bị chặn thì 401/403.
 */
@WebMvcTest(controllers = UserController.class)
@Import({SecurityConfig.class, JwtService.class, StaffAccessSecurityTest.WebSecurity.class})
@MockitoBean(types = ProductImageResourceResolver.class)
class StaffAccessSecurityTest {

    /** Test slice không nạp auto-config của Spring Security nên phải bật HttpSecurity ở đây. */
    @EnableWebSecurity
    static class WebSecurity {
    }

    private static final String STAFF_PATH = "/api/v1/staff/anything";
    private static final String ADMIN_PATH = "/api/v1/admin/anything";
    private static final String CREATE_PATH = "/api/v1/user/create";
    private static final String VALID_BODY = """
            {"user_name":"staff01","user_mail":"staff01@gmail.com","password":"Abc@1234","confirm_password":"Abc@1234",
             "phone_number":"0901234567","gender":"MALE","date_of_birth":"2000-01-01","role":"ADMIN",
             "staff_groups":["REVIEW"]}
            """;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private UserAccountService userAccountService;

    /**
     * Permission lấy đúng theo mapping sau V23: chỉ ADMIN có USER.CREATE; role STAFF chỉ còn AUTH.* và PROFILE.*,
     * quyền nghiệp vụ đến từ nhóm (Staff ở đây thuộc SUPPORT nên có USER.VIEW).
     */
    private Cookie tokenOf(String role) {
        List<String> permissions = switch (role) {
            case "ADMIN" -> List.of("USER.CREATE");
            case "STAFF" -> List.of("AUTH.LOGIN", "PROFILE.VIEW", "TASK.VIEW", "USER.VIEW");
            default -> List.of("USER.VIEW");
        };
        List<String> groups = "STAFF".equals(role) ? List.of("SUPPORT") : List.of();
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE,
                jwtService.createAccessToken(1L, List.of(role), groups, permissions));
    }

    private MockHttpServletRequestBuilder createRequest() {
        return post(CREATE_PATH).contentType(MediaType.APPLICATION_JSON).content(VALID_BODY);
    }

    @ParameterizedTest
    @ValueSource(strings = {STAFF_PATH, ADMIN_PATH})
    @DisplayName("Chưa đăng nhập: 401 kèm body message")
    void anonymousIsUnauthorized(String path) throws Exception {
        mockMvc.perform(get(path))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Not authenticated"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"BUYER", "SELLER"})
    @DisplayName("Buyer/Seller: 403 ở staff API và admin API")
    void buyerAndSellerAreForbidden(String role) throws Exception {
        mockMvc.perform(get(STAFF_PATH).cookie(tokenOf(role)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("Access denied"));
        mockMvc.perform(get(ADMIN_PATH).cookie(tokenOf(role))).andExpect(status().isForbidden());
    }

    @ParameterizedTest
    @ValueSource(strings = {"STAFF", "ADMIN"})
    @DisplayName("Staff/Admin: qua được security ở staff API")
    void staffAndAdminReachStaffApi(String role) throws Exception {
        mockMvc.perform(get(STAFF_PATH).cookie(tokenOf(role))).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/staff").cookie(tokenOf(role))).andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Admin API: Staff 403, Admin qua được, kể cả POST")
    void adminApiIsAdminOnly() throws Exception {
        mockMvc.perform(get(ADMIN_PATH).cookie(tokenOf("STAFF"))).andExpect(status().isForbidden());
        mockMvc.perform(post(ADMIN_PATH).cookie(tokenOf("STAFF"))).andExpect(status().isForbidden());
        mockMvc.perform(get(ADMIN_PATH).cookie(tokenOf("ADMIN"))).andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Tạo user: chưa đăng nhập 401")
    void createUserAnonymous() throws Exception {
        mockMvc.perform(createRequest()).andExpect(status().isUnauthorized());
    }

    @ParameterizedTest
    @ValueSource(strings = {"STAFF", "BUYER", "SELLER"})
    @DisplayName("Tạo user: Staff/Buyer/Seller 403")
    void createUserForbidden(String role) throws Exception {
        mockMvc.perform(createRequest().cookie(tokenOf(role))).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Tạo user: rule theo authority USER.CREATE, role ADMIN mà thiếu authority vẫn 403")
    void createUserRequiresAuthority() throws Exception {
        Cookie adminWithoutAuthority = new Cookie(AuthCookieFactory.ACCESS_COOKIE,
                jwtService.createAccessToken(1L, List.of("ADMIN"), List.of()));
        mockMvc.perform(createRequest().cookie(adminWithoutAuthority)).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Tạo user: Admin nhận 201 đúng dạng API_LIST_FULL.md")
    void createUserAsAdmin() throws Exception {
        when(userAccountService.createStaff(any(), any())).thenReturn(new CreateUserResponse(true,
                new CreateUserResponse.Data(7L, "staff01", "staff01@gmail.com", "0901234567", "MALE", null,
                        LocalDate.of(2000, 1, 1), BigDecimal.ZERO, List.of("STAFF"), List.of("REVIEW"))));

        mockMvc.perform(createRequest().cookie(tokenOf("ADMIN")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.userId").value(7))
                .andExpect(jsonPath("$.data.userMail").value("staff01@gmail.com"))
                .andExpect(jsonPath("$.data.dateOfBirth").value("2000-01-01"))
                .andExpect(jsonPath("$.data.address").isEmpty())
                .andExpect(jsonPath("$.data.rating").value(0))
                .andExpect(jsonPath("$.data.roles[0]").value("STAFF"))
                .andExpect(jsonPath("$.data.staff_groups[0]").value("REVIEW"));
    }

    @Test
    @DisplayName("Tạo user: dữ liệu sai 400, lỗi từ service giữ nguyên status và body message")
    void createUserErrors() throws Exception {
        mockMvc.perform(post(CREATE_PATH).cookie(tokenOf("ADMIN")).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").exists());

        when(userAccountService.createStaff(any(), any()))
                .thenThrow(new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "weak"));
        mockMvc.perform(createRequest().cookie(tokenOf("ADMIN")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.message").value("weak"));
    }

    @Test
    @DisplayName("Rule cũ vẫn giữ nguyên: inventory chỉ SELLER, API công khai không cần đăng nhập")
    void existingRulesStillHold() throws Exception {
        String myProducts = "/api/v1/product/my_products";
        mockMvc.perform(get(myProducts)).andExpect(status().isUnauthorized());
        mockMvc.perform(get(myProducts).cookie(tokenOf("BUYER"))).andExpect(status().isForbidden());
        mockMvc.perform(get(myProducts).cookie(tokenOf("STAFF"))).andExpect(status().isForbidden());
        mockMvc.perform(get(myProducts).cookie(tokenOf("SELLER"))).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/auction/auction_list")).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/carts/cart_list")).andExpect(status().isUnauthorized());
    }
}
