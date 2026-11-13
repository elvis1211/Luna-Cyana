package com.nexus.backend.review;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.review.dto.ReviewQueueListResponse;
import com.nexus.backend.review.dto.ReviewRequestDetailResponse;
import com.nexus.backend.review.repository.StaffReviewRepository;
import com.nexus.backend.review.repository.StaffReviewRepository.ProductRow;
import com.nexus.backend.review.repository.StaffReviewRepository.QueueRow;
import com.nexus.backend.review.service.StaffReviewService;
import com.nexus.backend.task.repository.StaffTaskRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.http.HttpStatus;
import tools.jackson.databind.json.JsonMapper;

/** Hàng đợi và chi tiết hồ sơ kiểm duyệt (S-05, phần đọc) — unit test, không cần DB. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class StaffReviewServiceTest {

    private static final Long STAFF = 3L;

    @Mock private StaffReviewRepository reviewRepository;
    @Mock private StaffTaskRepository taskRepository;

    private StaffReviewService service;

    @BeforeEach
    void setUp() {
        service = new StaffReviewService(reviewRepository, taskRepository, JsonMapper.builder().build());
        when(taskRepository.queuesWithGroupPermission(STAFF, "TASK.VIEW")).thenReturn(List.of("REVIEW"));
        when(reviewRepository.searchQueue(any(), any(), any(), any(), any(), any(), anyInt(), anyLong()))
                .thenReturn(List.of(row(7L, "PRODUCT_REVIEW", "PRODUCT", 6L, "OPEN")));
        when(reviewRepository.countQueue(any(), any(), any(), any(), any(), any())).thenReturn(1L);
    }

    private static QueueRow row(Long taskId, String taskType, String refType, Long refId, String status) {
        return new QueueRow(taskId, taskType, refType, refId, status, null, null, null, null, null,
                OffsetDateTime.now(), null, 6L, "Rolex", "Watches", "CONSIGNMENT", 5L, "seller", "/images/a.jpg", 2L);
    }

    private ApiException refused(Runnable call) {
        return assertThrows(ApiException.class, call::run);
    }

    @Test
    @DisplayName("Hồ sơ seller nộp hiện trong hàng đợi OPEN, request_id REV-007, loại CREATE, lần gửi = số quyết định + 1")
    void queueShowsSubmittedProduct() {
        ReviewQueueListResponse res = service.listQueue(STAFF, false, "OPEN", null, null, null, null, null);
        assertEquals(1, res.data().size());
        assertEquals("TSK-007", res.data().get(0).taskId());
        assertEquals("REV-007", res.data().get(0).refId());
        assertEquals("REVIEW", res.data().get(0).queue());
        assertEquals("CREATE", res.data().get(0).review().type());
        assertEquals("PENDING_REVIEW", res.data().get(0).review().status());
        assertEquals("CONSIGNMENT", res.data().get(0).review().inventoryType());
        assertEquals(3, res.data().get(0).review().submissionNo());
        assertEquals(1, res.pagination().totalItems());
    }

    @Test
    @DisplayName("Staff không thuộc nhóm REVIEW -> 403; Admin (phạm vi ALL) xem được")
    void queueRequiresReviewGroup() {
        when(taskRepository.queuesWithGroupPermission(STAFF, "TASK.VIEW")).thenReturn(List.of("SUPPORT"));
        assertEquals(HttpStatus.FORBIDDEN,
                refused(() -> service.listQueue(STAFF, false, "OPEN", null, null, null, null, null)).getStatus());
        service.listQueue(STAFF, true, "OPEN", null, null, null, null, null);
    }

    @Test
    @DisplayName("status / inventory_type / request_type / phân trang sai -> 400")
    void badParameters() {
        assertEquals(HttpStatus.BAD_REQUEST,
                refused(() -> service.listQueue(STAFF, false, "DONE", null, null, null, null, null)).getStatus());
        assertEquals(HttpStatus.BAD_REQUEST,
                refused(() -> service.listQueue(STAFF, false, "OPEN", null, "X", null, null, null)).getStatus());
        assertEquals(HttpStatus.BAD_REQUEST,
                refused(() -> service.listQueue(STAFF, false, "OPEN", null, null, "X", null, null)).getStatus());
        assertEquals(HttpStatus.BAD_REQUEST,
                refused(() -> service.listQueue(STAFF, false, "OPEN", null, null, null, 0, 20)).getStatus());
    }

    @Test
    @DisplayName("IN_PROGRESS của Staff chỉ gồm hồ sơ mình giữ; OPEN và Admin thì không lọc người nhận")
    void inProgressIsMine() {
        service.listQueue(STAFF, false, "IN_PROGRESS", null, null, null, null, null);
        verify(reviewRepository).searchQueue(eq("IN_PROGRESS"), any(), any(), any(), any(), eq(STAFF), anyInt(), anyLong());
        service.listQueue(STAFF, false, "OPEN", null, null, null, null, null);
        verify(reviewRepository).searchQueue(eq("OPEN"), any(), any(), any(), any(), eq(null), anyInt(), anyLong());
        service.listQueue(STAFF, true, "IN_PROGRESS", null, null, null, null, null);
        verify(reviewRepository).searchQueue(eq("IN_PROGRESS"), any(), any(), any(), any(), eq(null), anyInt(), anyLong());
    }

    @Test
    @DisplayName("keyword dạng REV-007/TSK-7 tìm theo mã; còn lại tìm theo tên (escape %, _)")
    void keywordIdOrName() {
        service.listQueue(STAFF, false, "OPEN", "REV-007", null, null, null, null);
        verify(reviewRepository).searchQueue(eq("OPEN"), eq(7L), eq(null), any(), any(), any(), anyInt(), anyLong());
        service.listQueue(STAFF, false, "OPEN", "50%_off", null, null, null, null);
        verify(reviewRepository).searchQueue(eq("OPEN"), eq(null), eq("%50\\%\\_off%"), any(), any(), any(), anyInt(), anyLong());
    }

    @Test
    @DisplayName("Chi tiết: task của hàng khác (ví dụ phiên đấu giá) hoặc mã sai -> 404")
    void detailRejectsOtherQueues() {
        when(reviewRepository.findQueueRow(9L)).thenReturn(row(9L, "AUCTION_REVIEW", "AUCTION", 6L, "OPEN"));
        assertEquals(HttpStatus.NOT_FOUND, refused(() -> service.detail(STAFF, false, "REV-009")).getStatus());
        assertEquals(HttpStatus.NOT_FOUND, refused(() -> service.detail(STAFF, false, "abc")).getStatus());
        assertEquals(HttpStatus.NOT_FOUND, refused(() -> service.detail(STAFF, false, "REV-404")).getStatus());
    }

    @Test
    @DisplayName("Chi tiết hồ sơ CREATE: bản gửi duyệt là dữ liệu sản phẩm, có lượt PENDING, không có current_version")
    void detailCreate() {
        when(reviewRepository.findQueueRow(7L)).thenReturn(row(7L, "PRODUCT_REVIEW", "PRODUCT", 6L, "OPEN"));
        when(reviewRepository.productRow(6L)).thenReturn(
                new ProductRow("Rolex", "Watches", "Rolex", null, "Good", "desc", BigDecimal.TEN, 1));
        when(reviewRepository.imagesOf(6L)).thenReturn(List.of("/images/a.jpg", "/images/b.jpg", "/images/c.jpg"));
        when(reviewRepository.roundsOf(6L)).thenReturn(List.of());
        ReviewRequestDetailResponse d = service.detail(STAFF, false, "REV-007");
        assertEquals("CREATE", d.type());
        assertEquals(3, d.product().imageUrls().size());
        assertEquals(null, d.currentVersion());
        assertEquals(List.of(), d.changedFields());
        assertEquals("PENDING", d.history().get(0).result());
        assertEquals(1, d.submissionNo());
    }

    @Test
    @DisplayName("Chi tiết hồ sơ EDIT: bản gửi duyệt lấy từ payload, current_version là bản đang bán, changed_fields đúng")
    void detailEdit() {
        when(reviewRepository.findQueueRow(8L)).thenReturn(row(8L, "PRODUCT_REVISION_REVIEW", "PRODUCT_REVISION", 31L, "OPEN"));
        when(reviewRepository.productRow(6L)).thenReturn(
                new ProductRow("Rolex", "Watches", "Rolex", null, "Good", "desc", BigDecimal.TEN, 1));
        when(reviewRepository.imagesOf(6L)).thenReturn(List.of("/images/a.jpg"));
        when(reviewRepository.roundsOf(6L)).thenReturn(List.of());
        when(reviewRepository.revisionPayload(31L)).thenReturn("""
                {"categoryId":1,"productName":"Rolex 2","productCondition":"Good","productBranch":"Rolex",
                 "description":"desc","price":99,"totalQuantity":1,"serialNumber":null}""");
        ReviewRequestDetailResponse d = service.detail(STAFF, false, "REV-008");
        assertEquals("EDIT", d.type());
        assertEquals("Rolex 2", d.product().name());
        assertEquals("Rolex", d.currentVersion().name());
        assertEquals(List.of("name", "price"), d.changedFields());
    }

    @Test
    @DisplayName("Staff khác nhóm không xem được chi tiết -> 403, không truy vấn dữ liệu")
    void detailRequiresGroup() {
        when(taskRepository.queuesWithGroupPermission(STAFF, "TASK.VIEW")).thenReturn(List.of());
        assertEquals(HttpStatus.FORBIDDEN, refused(() -> service.detail(STAFF, false, "REV-007")).getStatus());
        verify(reviewRepository, never()).findQueueRow(anyLong());
    }
}
