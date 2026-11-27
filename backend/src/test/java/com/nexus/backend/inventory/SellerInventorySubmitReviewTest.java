package com.nexus.backend.inventory;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.category.entity.Category;
import com.nexus.backend.category.repository.CategoryRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.exception.FieldIssue;
import com.nexus.backend.common.exception.FieldValidationException;
import com.nexus.backend.inventory.dto.request.UpdateProductRequest;
import com.nexus.backend.inventory.dto.response.CreateProductResponse;
import com.nexus.backend.inventory.dto.response.SubmitReviewResponse;
import com.nexus.backend.inventory.entity.Inventory;
import com.nexus.backend.inventory.entity.Warehouse;
import com.nexus.backend.inventory.repository.InventoryRepository;
import com.nexus.backend.inventory.repository.WarehouseRepository;
import com.nexus.backend.inventory.service.impl.SellerInventoryServiceImpl;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.enums.ReviewStatus;
import com.nexus.backend.product.enums.SalesChannel;
import com.nexus.backend.product.repository.ProductImageRepository;
import com.nexus.backend.product.repository.ProductRepository;
import com.nexus.backend.product.repository.ProductRevisionRepository;
import com.nexus.backend.product.service.ProductImageService;
import com.nexus.backend.task.TaskTypes;
import com.nexus.backend.task.entity.StaffTask;
import com.nexus.backend.task.service.StaffTaskService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import com.nexus.backend.common.util.PublicId;
import java.util.List;
import java.util.Optional;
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

/** S-04b: nộp sản phẩm lên duyệt và sửa sản phẩm theo trạng thái duyệt (unit test, không cần DB). */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class SellerInventorySubmitReviewTest {

    private static final Long SELLER = 5L;
    private static final Long OTHER_SELLER = 9L;
    private static final Long PRODUCT = 6L;
    private static final String DESCRIPTION = "A".repeat(30);

    @Mock private ProductRepository productRepository;
    @Mock private ProductImageRepository productImageRepository;
    @Mock private InventoryRepository inventoryRepository;
    @Mock private WarehouseRepository warehouseRepository;
    @Mock private CategoryRepository categoryRepository;
    @Mock private UserRepository userRepository;
    @Mock private ProductRevisionRepository productRevisionRepository;
    @Mock private ProductImageService productImageService;
    @Mock private StaffTaskService staffTaskService;

    private SellerInventoryServiceImpl service;
    private Product product;
    private Inventory inventory;

    @BeforeEach
    void setUp() {
        service = new SellerInventoryServiceImpl(productRepository, productImageRepository, inventoryRepository,
                warehouseRepository, categoryRepository, userRepository, productRevisionRepository,
                productImageService, staffTaskService, JsonMapper.builder().build());

        Category category = new Category();
        category.setCategoryId(1L);
        category.setStatus("ACTIVE");
        product = new Product();
        product.setProductId(PRODUCT);
        product.setShippingWeightGrams(750); product.setShippingLengthCm(25); product.setShippingWidthCm(18); product.setShippingHeightCm(12);
        product.setCategory(category);
        product.setProductName("Rolex");
        product.setDescription(DESCRIPTION);
        product.setProductCondition("Good");
        product.setPrice(BigDecimal.TEN);
        product.setStatus("ACTIVE");
        product.setCreatedAt(OffsetDateTime.now());
        product.setReviewStatus(ReviewStatus.DRAFT);
        product.setSalesChannel(SalesChannel.DIRECT_SALE);

        Warehouse warehouse = new Warehouse();
        warehouse.setWarehouseId(1L);
        inventory = new Inventory();
        inventory.setInventoryId(1L);
        inventory.setWarehouse(warehouse);
        inventory.setProduct(product);
        inventory.setSku("SKU-6");
        inventory.setTotalQuantity(3);
        inventory.setReservedQuantity(0);

        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));
        when(productRepository.findByIdForUpdate(PRODUCT)).thenReturn(Optional.of(product));
        when(inventoryRepository.findByUserUserIdAndProductProductId(SELLER, PRODUCT)).thenReturn(List.of(inventory));
        when(inventoryRepository.findByUserUserIdAndProductProductId(OTHER_SELLER, PRODUCT)).thenReturn(List.of());
        when(productRepository.findProductIdsWithAuctionStatus(anyList(), anyList())).thenReturn(List.of());
        when(productImageService.checkImagesForSubmit(PRODUCT)).thenReturn(List.of());
        when(staffTaskService.open(anyString(), anyString(), anyLong())).thenReturn(task(77L));
        when(productRevisionRepository.insertPending(anyLong(), anyString())).thenReturn(Optional.of(31L));
    }

    private static StaffTask task(Long id) {
        return new StaffTask(id, "REVIEW", TaskTypes.PRODUCT_REVIEW, "PRODUCT", PRODUCT, StaffTask.OPEN,
                null, null, null, null, OffsetDateTime.now(), null, null);
    }

    private ApiException refused(Long userId) {
        return assertThrows(ApiException.class, () -> service.submitReview(userId, "6"));
    }

    private List<FieldIssue> issues() {
        FieldValidationException ex = assertThrows(FieldValidationException.class, () -> service.submitReview(SELLER, "6"));
        assertEquals(HttpStatus.UNPROCESSABLE_CONTENT, ex.getStatus());
        return ex.getErrors();
    }

    private static boolean hasField(List<FieldIssue> issues, String field) {
        return issues.stream().anyMatch(i -> i.field().equals(field));
    }

    @Test
    void cannotSubmitAfterCategoryIsDeactivated() {
        product.getCategory().setStatus("INACTIVE");

        assertTrue(hasField(issues(), "categoryId"));
        assertEquals(ReviewStatus.DRAFT, product.getReviewStatus());
        verify(staffTaskService, never()).open(anyString(), anyString(), anyLong());
    }

    // ------------------------------------------------------------------ nộp thành công

    @Test
    @DisplayName("AC-03: nộp đủ dữ liệu -> PENDING_REVIEW và mở đúng 1 task PRODUCT_REVIEW")
    void submitOk() {
        SubmitReviewResponse res = service.submitReview(SELLER, "PRD-006");
        assertEquals(ReviewStatus.PENDING_REVIEW, product.getReviewStatus());
        assertNotNull(product.getSubmittedAt());
        assertEquals("PENDING_REVIEW", res.reviewStatus());
        assertEquals("TSK-077", res.taskId());
        verify(staffTaskService, times(1)).open(TaskTypes.PRODUCT_REVIEW, "PRODUCT", PRODUCT);
    }

    @Test
    @DisplayName("Ký gửi có tình trạng, có số seri và số lượng 1 -> nộp được")
    void submitConsignmentWithSerial() {
        product.setSalesChannel(SalesChannel.CONSIGNMENT);
        product.setSerialNumber("SN-1");
        inventory.setTotalQuantity(1);
        assertEquals("PENDING_REVIEW", service.submitReview(SELLER, "6").reviewStatus());
    }

    // ------------------------------------------------------------------ thiếu từng trường bắt buộc (AC-02)

    @Test
    @DisplayName("AC-02: thiếu sales_channel -> 422 lỗi ở salesChannel, không mở task")
    void missingChannel() {
        product.setSalesChannel(null);
        assertTrue(hasField(issues(), "salesChannel"));
        assertEquals(ReviewStatus.DRAFT, product.getReviewStatus());
        verify(staffTaskService, never()).open(anyString(), anyString(), anyLong());
    }

    @Test
    @DisplayName("AC-02: ảnh không đạt (ít hơn 3 / quá 10 / file hỏng) -> 422 lỗi ở images")
    void badImages() {
        when(productImageService.checkImagesForSubmit(PRODUCT)).thenReturn(List.of("Product must have 3 to 10 images (has 2)"));
        assertTrue(hasField(issues(), "images"));
    }

    @Test
    @DisplayName("BR-INV-03 v0.8: mô tả 24 hoặc 2001 ký tự -> 422 lỗi ở description")
    void directSaleDescriptionOutOfRange() {
        for (int length : new int[] {0, 24, 2001}) {
            product.setDescription("A".repeat(length));
            assertTrue(hasField(issues(), "description"), "length " + length);
        }
    }

    @Test
    @DisplayName("Mô tả đúng 25 và 2000 ký tự -> hợp lệ")
    void directSaleDescriptionBoundaries() {
        for (int length : new int[] {25, 2000}) {
            product.setReviewStatus(ReviewStatus.DRAFT);
            product.setDescription("A".repeat(length));
            assertEquals("PENDING_REVIEW", service.submitReview(SELLER, "6").reviewStatus(), "length " + length);
        }
    }

    @Test
    @DisplayName("AC-02: ký gửi thiếu tình trạng (condition) -> 422 lỗi ở productCondition")
    void consignmentNeedsCondition() {
        product.setSalesChannel(SalesChannel.CONSIGNMENT);
        product.setProductCondition("  ");
        assertTrue(hasField(issues(), "productCondition"));
    }

    @Test
    @DisplayName("AC-02: có số seri mà số lượng khác 1 -> 422 lỗi ở totalQuantity")
    void serialNeedsQuantityOne() {
        product.setSerialNumber("SN-1");
        assertTrue(hasField(issues(), "totalQuantity"));
        inventory.setTotalQuantity(1);
        assertEquals("PENDING_REVIEW", service.submitReview(SELLER, "6").reviewStatus());
    }

    @Test
    @DisplayName("AC-02: thiếu nhiều trường -> một response liệt kê đủ lỗi từng trường")
    void reportsEveryProblemAtOnce() {
        product.setSalesChannel(null);
        when(productImageService.checkImagesForSubmit(PRODUCT)).thenReturn(List.of("too few images"));
        List<FieldIssue> issues = issues();
        assertTrue(hasField(issues, "salesChannel"));
        assertTrue(hasField(issues, "images"));
    }

    // ------------------------------------------------------------------ trạng thái / quyền sở hữu

    @Test
    @DisplayName("AC-03: nộp lần hai (đã PENDING_REVIEW) -> 409, không sinh task thứ hai")
    void submitTwice() {
        service.submitReview(SELLER, "6");
        assertEquals(HttpStatus.CONFLICT, refused(SELLER).getStatus());
        verify(staffTaskService, times(1)).open(anyString(), anyString(), anyLong());
    }

    @Test
    @DisplayName("Sản phẩm đã APPROVED không nộp lại được -> 409")
    void approvedCannotBeSubmitted() {
        product.setReviewStatus(ReviewStatus.APPROVED);
        assertEquals(HttpStatus.CONFLICT, refused(SELLER).getStatus());
    }

    @Test
    @DisplayName("AC-08: REJECTED sửa xong nộp lại được nhiều lần, mỗi lần mở 1 task mới và xoá lý do cũ")
    void rejectedCanResubmitEveryTime() {
        for (int round = 1; round <= 3; round++) {
            product.setReviewStatus(ReviewStatus.REJECTED);
            product.setRejectReason("Ảnh mờ");
            assertEquals("PENDING_REVIEW", service.submitReview(SELLER, "6").reviewStatus());
            assertNull(product.getRejectReason());
            verify(staffTaskService, times(round)).open(TaskTypes.PRODUCT_REVIEW, "PRODUCT", PRODUCT);
        }
    }

    @Test
    @DisplayName("AC-04: sản phẩm của seller khác, hoặc không tồn tại -> 404")
    void otherSellerOrMissing() {
        assertEquals(HttpStatus.NOT_FOUND, refused(OTHER_SELLER).getStatus());
        when(productRepository.findByIdForUpdate(PRODUCT)).thenReturn(Optional.empty());
        assertEquals(HttpStatus.NOT_FOUND, refused(SELLER).getStatus());
        verify(staffTaskService, never()).open(anyString(), anyString(), anyLong());
    }

    @Test
    @DisplayName("productId sai định dạng -> 400")
    void invalidId() {
        ApiException ex = assertThrows(ApiException.class, () -> service.submitReview(SELLER, "abc"));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    // ------------------------------------------------------------------ sửa / xoá theo trạng thái

    private UpdateProductRequest update(SalesChannel channel) {
        return new UpdateProductRequest("1", "New name", "Good", "Rolex", DESCRIPTION, BigDecimal.valueOf(99), 5, channel, null);
    }

    @Test
    @DisplayName("AC-04: PENDING_REVIEW không sửa được (409) và không xoá được (409); seller khác 404")
    void pendingCannotBeEditedOrDeleted() {
        product.setReviewStatus(ReviewStatus.PENDING_REVIEW);
        assertEquals(HttpStatus.CONFLICT,
                assertThrows(ApiException.class, () -> service.updateProduct(SELLER, "6", update(null))).getStatus());
        assertEquals(HttpStatus.CONFLICT,
                assertThrows(ApiException.class, () -> service.deleteProduct(SELLER, PRODUCT)).getStatus());
        assertEquals(HttpStatus.NOT_FOUND,
                assertThrows(ApiException.class, () -> service.updateProduct(OTHER_SELLER, "6", update(null))).getStatus());
        assertEquals(HttpStatus.NOT_FOUND,
                assertThrows(ApiException.class, () -> service.deleteProduct(OTHER_SELLER, PRODUCT)).getStatus());
    }

    @Test
    @DisplayName("AC-09: đổi sales_channel của sản phẩm đã tạo -> 409; gửi lại đúng kênh cũ thì sửa bình thường")
    void salesChannelCannotChange() {
        assertEquals(HttpStatus.CONFLICT, assertThrows(ApiException.class,
                () -> service.updateProduct(SELLER, "6", update(SalesChannel.CONSIGNMENT))).getStatus());
        assertEquals(SalesChannel.DIRECT_SALE, product.getSalesChannel());
        service.updateProduct(SELLER, "6", update(SalesChannel.DIRECT_SALE));
        assertEquals("New name", product.getProductName());
    }

    @Test
    @DisplayName("AC-05: REJECTED sửa xong vẫn là REJECTED (giữ lý do) cho tới khi nộp lại")
    void rejectedEditKeepsStatusAndReason() {
        product.setReviewStatus(ReviewStatus.REJECTED);
        product.setRejectReason("Ảnh mờ");
        CreateProductResponse res = service.updateProduct(SELLER, "6", update(null));
        assertEquals(ReviewStatus.REJECTED, product.getReviewStatus());
        assertEquals("Ảnh mờ", res.rejectReason());
        assertEquals("New name", product.getProductName());
    }

    @Test
    @DisplayName("v0.8 BR-MOD-04: sửa APPROVED đổi nội dung -> bản chỉnh sửa chờ duyệt (không chứa giá/số lượng); giá và số lượng áp dụng ngay")
    void approvedEditCreatesRevision() {
        product.setReviewStatus(ReviewStatus.APPROVED);
        CreateProductResponse res = service.updateProduct(SELLER, "6", update(null));

        // Nội dung: bản đang bán không đổi cho tới khi REVIEW duyệt
        assertEquals("Rolex", product.getProductName());
        // Giá và số lượng: áp dụng ngay
        assertEquals(0, BigDecimal.valueOf(99).compareTo(product.getPrice()));
        assertEquals(5, inventory.getTotalQuantity());
        assertEquals(ReviewStatus.APPROVED, product.getReviewStatus());
        assertEquals("31", res.revisionId());
        var payload = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(productRevisionRepository).insertPending(eq(PRODUCT), payload.capture());
        assertTrue(payload.getValue().contains("\"productName\":\"New name\""));
        assertTrue(!payload.getValue().contains("price") && !payload.getValue().contains("totalQuantity"));
        verify(staffTaskService).open(TaskTypes.PRODUCT_REVISION_REVIEW, "PRODUCT_REVISION", 31L);
        verify(staffTaskService, never()).open(eq(TaskTypes.PRODUCT_REVIEW), anyString(), anyLong());
    }

    @Test
    @DisplayName("v0.8: sửa APPROVED chỉ đổi giá và số lượng -> áp dụng ngay, không tạo bản chỉnh sửa")
    void approvedPriceAndQuantityApplyImmediately() {
        product.setReviewStatus(ReviewStatus.APPROVED);
        var request = new UpdateProductRequest(PublicId.format(PublicId.CATEGORY, product.getCategory().getCategoryId()),
                product.getProductName(), product.getProductCondition(), product.getProductBranch(), product.getDescription(),
                BigDecimal.valueOf(55), 7, null, product.getSerialNumber());
        CreateProductResponse res = service.updateProduct(SELLER, "6", request);
        assertEquals(null, res.revisionId());
        assertEquals(0, BigDecimal.valueOf(55).compareTo(product.getPrice()));
        assertEquals(7, inventory.getTotalQuantity());
        verify(productRevisionRepository, never()).insertPending(anyLong(), anyString());
        verify(staffTaskService, never()).open(anyString(), anyString(), anyLong());
    }

    @Test
    @DisplayName("v0.8: đổi bộ ảnh của sản phẩm APPROVED -> vào bản chỉnh sửa (imageUrls), ảnh đang bán không đổi")
    void approvedImageChangeGoesToRevision() {
        product.setReviewStatus(ReviewStatus.APPROVED);
        List<String> next = List.of("/images/product-6-a.jpg", "/images/product-6-b.jpg", "/images/product-6-c.jpg");
        when(productImageService.validateRevisionImages(eq(PRODUCT), any())).thenReturn(next);
        when(productImageService.currentImageUrls(PRODUCT)).thenReturn(List.of("/images/old-1.jpg", "/images/old-2.jpg", "/images/old-3.jpg"));
        var request = new UpdateProductRequest(PublicId.format(PublicId.CATEGORY, product.getCategory().getCategoryId()),
                product.getProductName(), product.getProductCondition(), product.getProductBranch(), product.getDescription(),
                product.getPrice(), inventory.getTotalQuantity(), null, product.getSerialNumber(), next);
        var payload = org.mockito.ArgumentCaptor.forClass(String.class);
        assertEquals("31", service.updateProduct(SELLER, "6", request).revisionId());
        verify(productRevisionRepository).insertPending(eq(PRODUCT), payload.capture());
        assertTrue(payload.getValue().contains("product-6-a.jpg"));
    }

    @Test
    @DisplayName("v0.8 BR-MOD-04: hàng ký gửi đang có yêu cầu dịch vụ -> khoá sửa và xoá (409)")
    void activeConsignmentLocksEditing() {
        product.setReviewStatus(ReviewStatus.APPROVED);
        when(productRepository.hasActiveConsignment(PRODUCT)).thenReturn(true);
        assertEquals(HttpStatus.CONFLICT, assertThrows(ApiException.class,
                () -> service.updateProduct(SELLER, "6", update(null))).getStatus());
        verify(productRevisionRepository, never()).insertPending(anyLong(), anyString());
    }

    @Test
    void directSaleRevisionWithShortDescriptionDoesNotOpenTask() {
        product.setReviewStatus(ReviewStatus.APPROVED);
        var request = new UpdateProductRequest("1", "New name", "Good", "Rolex",
                "Short", BigDecimal.valueOf(99), 5);
        var failure = assertThrows(FieldValidationException.class,
                () -> service.updateProduct(SELLER, "6", request));
        assertTrue(hasField(failure.getErrors(), "description"));
        verify(staffTaskService, never()).open(anyString(), anyString(), anyLong());
    }

    @Test
    @DisplayName("Đã có bản sửa đang chờ duyệt -> 409, không mở thêm task")
    void secondPendingRevision() {
        product.setReviewStatus(ReviewStatus.APPROVED);
        when(productRevisionRepository.insertPending(anyLong(), anyString())).thenReturn(Optional.empty());
        assertEquals(HttpStatus.CONFLICT, assertThrows(ApiException.class,
                () -> service.updateProduct(SELLER, "6", update(null))).getStatus());
        verify(staffTaskService, never()).open(anyString(), anyString(), any());
    }
}
