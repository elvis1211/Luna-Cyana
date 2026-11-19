package com.nexus.backend.review;

import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staff.product.service.StaffProductReviewService;
import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class ReviewHistoryIntegrationTest {
    private static final String URL = "/api/v1/staff/review/history";
    @Autowired JdbcTemplate jdbc;
    @Autowired JwtService jwt;
    @Autowired MockMvc mvc;
    @Autowired StaffProductReviewService decisions;
    long reviewer;
    long seller;
    long warehouse;
    long product;
    Cookie reviewCookie;

    @BeforeEach
    void setup() {
        reviewer = user("STAFF", "REVIEW");
        seller = user("SELLER", null);
        warehouse = jdbc.queryForObject("""
                insert into catalog.warehouse(warehouse_name, warehouse_address)
                values ('History warehouse', 'QA') returning warehouse_id
                """, Long.class);
        product = product("History watch", "DIRECT_SALE");
        reviewCookie = cookie(reviewer, "STAFF", "PRODUCT.REVIEW");
    }

    @Test
    void realApproveAndRejectAppearWithUnchangedFrontendContract() throws Exception {
        long approvedTask = task(product, reviewer, "IN_PROGRESS");
        decisions.approve(reviewer, PublicId.format(PublicId.PRODUCT, product));
        long rejectedProduct = product("Rejected watch", "CONSIGNMENT");
        long rejectedTask = task(rejectedProduct, reviewer, "IN_PROGRESS");
        decisions.reject(reviewer, PublicId.format(PublicId.PRODUCT, rejectedProduct), "Blurry image");
        mvc.perform(get(URL).cookie(reviewCookie)).andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.page").value(1))
                .andExpect(jsonPath("$.pagination.size").value(20))
                .andExpect(jsonPath("$.pagination.total_items").value(2))
                .andExpect(jsonPath("$.data[0].request_id").value("REV-%03d".formatted(rejectedTask)))
                .andExpect(jsonPath("$.data[0].task_id").value("TSK-%03d".formatted(rejectedTask)))
                .andExpect(jsonPath("$.data[0].product_id").value(PublicId.format(PublicId.PRODUCT, rejectedProduct)))
                .andExpect(jsonPath("$.data[0].type").value("CREATE"))
                .andExpect(jsonPath("$.data[0].inventory_type").value("CONSIGNMENT"))
                .andExpect(jsonPath("$.data[0].changed_fields").isEmpty())
                .andExpect(jsonPath("$.data[0].seller_id").value(seller))
                .andExpect(jsonPath("$.data[0].seller_name").isNotEmpty())
                .andExpect(jsonPath("$.data[0].result").value("REJECTED"))
                .andExpect(jsonPath("$.data[0].reject_reason").value("Blurry image"))
                .andExpect(jsonPath("$.data[0].decided_at").isNotEmpty())
                .andExpect(jsonPath("$.data[1].task_id").value("TSK-%03d".formatted(approvedTask)))
                .andExpect(jsonPath("$.data[1].result").value("APPROVED"))
                .andExpect(jsonPath("$.data[1].reject_reason").isEmpty());
    }

    @Test
    void neverReturnsOtherReviewersEvenWithAllScopeOrViewerQueryParameter() throws Exception {
        long other = user("STAFF", "REVIEW");
        history(product, other, "APPROVED", "2026-11-18T10:00:00Z", false);
        long mine = history(product, reviewer, "REJECTED", "2026-11-17T10:00:00Z", false);
        mvc.perform(get(URL).cookie(cookie(reviewer, "STAFF", "PRODUCT.REVIEW", "PRODUCT.REVIEW:ALL"))
                        .param("reviewer_id", Long.toString(other)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.pagination.total_items").value(1))
                .andExpect(jsonPath("$.data[0].task_id").value("TSK-%03d".formatted(mine)));
    }

    @Test
    void paginationUsesOneBasedPagesAndStableTieBreakWithoutInventoryDuplicates() throws Exception {
        long secondWarehouse = jdbc.queryForObject("""
                insert into catalog.warehouse(warehouse_name, warehouse_address)
                values ('Second warehouse', 'QA') returning warehouse_id
                """, Long.class);
        jdbc.update("insert into catalog.inventory(user_id, warehouse_id, product_id, total_quantity) values (?, ?, ?, 1)",
                seller, secondWarehouse, product);
        long first = history(product, reviewer, "APPROVED", "2026-11-18T10:00:00Z", false);
        long second = history(product, reviewer, "REJECTED", "2026-11-18T10:00:00Z", false);
        long third = history(product, reviewer, "APPROVED", "2026-11-18T10:00:00Z", true);
        mvc.perform(get(URL).cookie(reviewCookie).param("size", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.pagination.total_items").value(3))
                .andExpect(jsonPath("$.pagination.total_pages").value(2))
                .andExpect(jsonPath("$.data[0].task_id").value("TSK-%03d".formatted(third)))
                .andExpect(jsonPath("$.data[1].task_id").value("TSK-%03d".formatted(second)));
        mvc.perform(get(URL).cookie(reviewCookie).param("page", "2").param("size", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.pagination.page").value(2))
                .andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].task_id").value("TSK-%03d".formatted(first)));
        mvc.perform(get(URL).cookie(reviewCookie).param("page", "3").param("size", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data").isEmpty())
                .andExpect(jsonPath("$.pagination.total_items").value(3));
    }

    @Test
    void filtersCombineAndDateUpperBoundIsExclusive() throws Exception {
        history(product, reviewer, "REJECTED", "2026-11-18T00:00:00Z", true);
        history(product, reviewer, "REJECTED", "2026-11-19T00:00:00Z", true);
        history(product, reviewer, "APPROVED", "2026-11-18T12:00:00Z", true);
        history(product, reviewer, "REJECTED", "2026-11-18T12:00:00Z", false);
        history(product("Other channel", "CONSIGNMENT"), reviewer, "REJECTED", "2026-11-18T12:00:00Z", true);
        mvc.perform(get(URL).cookie(reviewCookie).param("result", "REJECTED").param("request_type", "EDIT")
                        .param("inventory_type", "DIRECT_SALE").param("decided_from", "2026-11-18T07:00:00+07:00")
                        .param("decided_to", "2026-11-19T07:00:00+07:00"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.pagination.total_items").value(1))
                .andExpect(jsonPath("$.data[0].type").value("EDIT"))
                .andExpect(jsonPath("$.data[0].changed_fields[0]").value("description"))
                .andExpect(jsonPath("$.data[0].reject_reason").value("Not acceptable"));
    }

    @Test
    void keywordSupportsRequestTaskSellerIdAndLiteralSpecialCharacters() throws Exception {
        jdbc.update("update catalog.product set product_name = ? where product_id = ?", "50%_\\off", product);
        long myTask = history(product, reviewer, "APPROVED", "2026-11-18T10:00:00Z", false);
        history(product("Ordinary watch", "DIRECT_SALE"), reviewer, "APPROVED", "2026-11-18T10:00:00Z", false);
        for (String keyword : List.of("REV-%03d".formatted(myTask), "TSK-" + myTask, "50%_\\off")) {
            mvc.perform(get(URL).cookie(reviewCookie).param("keyword", keyword))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.pagination.total_items").value(1))
                    .andExpect(jsonPath("$.data[0].task_id").value("TSK-%03d".formatted(myTask)));
        }
        mvc.perform(get(URL).cookie(reviewCookie).param("keyword", Long.toString(seller)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.pagination.total_items").value(2));
        String sellerName = jdbc.queryForObject("select user_name from identity.users where user_id = ?", String.class, seller);
        mvc.perform(get(URL).cookie(reviewCookie).param("keyword", sellerName))
                .andExpect(status().isOk()).andExpect(jsonPath("$.pagination.total_items").value(2));
    }

    @Test
    void brandCategoryAndPrimaryImageMapToExistingDto() throws Exception {
        jdbc.update("update catalog.product set product_branch = 'Nexus Brand' where product_id = ?", product);
        jdbc.update("insert into catalog.product_image(product_id,image_url,is_primary,display_order) values (?, '/secondary.jpg', false, 0), (?, '/primary.jpg', true, 1)", product, product);
        history(product, reviewer, "APPROVED", "2026-11-18T10:00:00Z", false);
        mvc.perform(get(URL).cookie(reviewCookie)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].product_subtitle").value("Nexus Brand"))
                .andExpect(jsonPath("$.data[0].cover_url").value("/primary.jpg"));
    }

    @Test
    void emptyHistoryHasValidPagination() throws Exception {
        mvc.perform(get(URL).cookie(reviewCookie)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data").isEmpty()).andExpect(jsonPath("$.pagination.total_items").value(0))
                .andExpect(jsonPath("$.pagination.total_pages").value(1));
    }

    @ParameterizedTest
    @ValueSource(strings = {"SUPPORT", "AUCTION", "OPERATIONS", "FINANCE"})
    void otherGroupsCannotUseStaleReviewPermission(String group) throws Exception {
        long other = user("STAFF", group);
        mvc.perform(get(URL).cookie(cookie(other, "STAFF", "PRODUCT.REVIEW", "TASK.VIEW")))
                .andExpect(status().isForbidden());
    }

    @Test
    void anonymousBuyerSellerAndMissingPermissionAreRejected() throws Exception {
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
        for (String role : List.of("BUYER", "SELLER")) {
            mvc.perform(get(URL).cookie(cookie(seller, role, "PRODUCT.REVIEW"))).andExpect(status().isForbidden());
        }
        mvc.perform(get(URL).cookie(cookie(reviewer, "STAFF", "TASK.VIEW"))).andExpect(status().isForbidden());
    }

    @Test
    void revokedMembershipIsEffectiveWithOldToken() throws Exception {
        jdbc.update("delete from identity.staff_group_member where user_id = ?", reviewer);
        mvc.perform(get(URL).cookie(reviewCookie)).andExpect(status().isForbidden());
    }

    @ParameterizedTest
    @ValueSource(strings = {"page=0", "page=-1", "size=0", "size=101", "page=abc", "result=PENDING",
            "request_type=DELETE", "inventory_type=OTHER", "decided_from=no-date",
            "decided_to=2026-11-18", "decided_from=2026-11-19T00:00:00Z&decided_to=2026-11-18T00:00:00Z"})
    void invalidParametersReturn400(String query) throws Exception {
        mvc.perform(get(URL + "?" + query).cookie(reviewCookie)).andExpect(status().isBadRequest());
    }

    @Test
    void overlongKeywordReturns400() throws Exception {
        mvc.perform(get(URL).cookie(reviewCookie).param("keyword", "a".repeat(101)))
                .andExpect(status().isBadRequest());
    }

    private long user(String role, String group) {
        String name = "history-" + UUID.randomUUID();
        long id = jdbc.queryForObject("insert into identity.users(user_name, password, user_mail) values (?, 'x', ?) returning user_id",
                Long.class, name, name + "@example.com");
        jdbc.update("insert into identity.role_user(user_id,role_id) select ?,role_id from identity.role where role_name = ?", id, role);
        if (group != null) jdbc.update("insert into identity.staff_group_member(user_id,group_code) values (?, ?)", id, group);
        return id;
    }

    private Cookie cookie(long id, String role, String... permissions) {
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwt.createAccessToken(id, List.of(role), List.of(permissions)));
    }

    private long product(String name, String channel) {
        long id = jdbc.queryForObject("""
                insert into catalog.product(category_id,product_name,price,status,review_status,sales_channel)
                values ((select min(category_id) from catalog.category), ?,100,'DRAFT','PENDING_REVIEW',?) returning product_id
                """, Long.class, name, channel);
        jdbc.update("insert into catalog.inventory(user_id,warehouse_id,product_id,total_quantity) values (?, ?, ?, 1)", seller, warehouse, id);
        return id;
    }

    private long task(long id, long actor, String state) {
        return jdbc.queryForObject("""
                insert into ops.staff_task(task_type,ref_type,ref_id,queue,status,assignee_id,claimed_at,lease_expires_at,closed_at)
                values ('PRODUCT_REVIEW','PRODUCT',?,'REVIEW',?,?,now(),
                    case when ? = 'IN_PROGRESS' then now()+interval '1 hour' else null end,
                    case when ? = 'DONE' then now() else null end) returning task_id
                """, Long.class, id, state, actor, state, state);
    }

    private long history(long id, long actor, String result, String timestamp, boolean edit) {
        long t = task(id, actor, "DONE");
        Long revision = edit ? jdbc.queryForObject("insert into catalog.product_revision(product_id,status,payload) values (?, 'APPROVED', '{}') returning revision_id", Long.class, id) : null;
        jdbc.update("""
                insert into catalog.product_review_history(product_id,decision,reason,reviewer_id,decided_at,revision_id,task_id,changed_fields)
                values (?, ?, ?, ?, ?::timestamptz, ?, ?, ?::jsonb)
                """, id, result, result.equals("REJECTED") ? "Not acceptable" : null, actor, timestamp, revision, t,
                edit ? "[\"description\"]" : null);
        return t;
    }
}
