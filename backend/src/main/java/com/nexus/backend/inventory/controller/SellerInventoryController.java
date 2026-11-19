package com.nexus.backend.inventory.controller;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.inventory.dto.request.CreateProductRequest;
import com.nexus.backend.inventory.dto.request.UpdateProductRequest;
import com.nexus.backend.inventory.dto.response.CreateProductResponse;
import com.nexus.backend.inventory.dto.response.DeleteProductResponse;
import com.nexus.backend.inventory.dto.response.MyProductsResponse;
import com.nexus.backend.inventory.dto.response.SubmitReviewResponse;
import com.nexus.backend.inventory.service.SellerInventoryService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import com.nexus.backend.staff.product.service.StaffProductReviewService;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Inventory của seller — đường dẫn theo API_LIST_FULL.md (/api/v1/product/...).
 * Quyền SELLER được khai báo ở SecurityConfig; userId luôn lấy từ token, không nhận từ client.
 */
@RestController
@RequestMapping("/api/v1/product")
@Tag(name = "Seller Inventory", description = "Xem, tìm, thêm và xoá sản phẩm trong inventory của seller")
public class SellerInventoryController {

    private final SellerInventoryService inventoryService;

    private final StaffProductReviewService productReviews;

    public SellerInventoryController(SellerInventoryService inventoryService, StaffProductReviewService productReviews) {
        this.productReviews = productReviews;
        this.inventoryService = inventoryService;
    }

    @GetMapping("/{productId}/review-history")
    @PreAuthorize("hasRole('SELLER')")
    public Map<String, Object> reviewHistory(@AuthenticationPrincipal AuthenticatedUser user,
                                             @PathVariable String productId) {
        return productReviews.sellerHistory(user.userId(), productId);
    }

    @Operation(summary = "Danh sách sản phẩm trong inventory của tôi — lọc/tìm/sắp xếp/phân trang",
            description = "keyword: tìm theo tên, thương hiệu, danh mục. status: DRAFT|ACTIVE|INACTIVE. "
                    + "sales_channel: DIRECT_SALE|CONSIGNMENT. review_status: DRAFT|PENDING_REVIEW|APPROVED|REJECTED. "
                    + "category_id (hoặc categoryId): CAT-001 hoặc 1. "
                    + "sortBy=createdAt (mặc định) | price | quantity (tồn kho), order=desc (mặc định) hoặc asc. "
                    + "page bắt đầu từ 1, size tối đa 100. Chỉ trả sản phẩm của chính seller.")
    @GetMapping("/my_products")
    public MyProductsResponse myProducts(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String categoryId,
            @RequestParam(name = "category_id", required = false) String categoryIdSnake,
            @RequestParam(required = false) String status,
            @RequestParam(name = "sales_channel", required = false) String salesChannel,
            @RequestParam(name = "review_status", required = false) String reviewStatus,
            @RequestParam(required = false) String sortBy,
            @RequestParam(required = false) String order,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size) {
        String category = categoryId != null && !categoryId.isBlank() ? categoryId : categoryIdSnake;
        return inventoryService.listMyProducts(
                principal.userId(), keyword, category, status, salesChannel, reviewStatus, sortBy, order, page, size);
    }

    @Operation(summary = "Thêm sản phẩm mới vào inventory của tôi (trạng thái khởi tạo DRAFT)")
    @PostMapping("/create_product")
    public ResponseEntity<CreateProductResponse> createProduct(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody CreateProductRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED).body(inventoryService.addProduct(principal.userId(), body));
    }

    @Operation(summary = "Sửa sản phẩm trong inventory của tôi",
            description = "productId dạng PRD-007 hoặc 7. DRAFT/REJECTED: sửa trực tiếp. APPROVED: tạo bản sửa chờ duyệt (bản đang bán "
                    + "không đổi). PENDING_REVIEW, đang trong phiên đấu giá còn hiệu lực, hoặc đổi sales_channel -> 409. "
                    + "Sản phẩm của seller khác -> 404.")
    @PutMapping("/{productId}")
    public CreateProductResponse updateProduct(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable String productId,
            @Valid @RequestBody UpdateProductRequest body) {
        return inventoryService.updateProduct(principal.userId(), productId, body);
    }

    @Operation(summary = "Nộp sản phẩm lên duyệt (DRAFT/REJECTED -> PENDING_REVIEW, mở 1 task REVIEW)",
            description = "Thiếu dữ liệu bắt buộc -> 422 kèm danh sách lỗi theo từng trường. Sản phẩm không ở DRAFT/REJECTED "
                    + "(đã nộp rồi, đã duyệt) -> 409. Sản phẩm của seller khác hoặc không tồn tại -> 404. Buyer -> 403.")
    @PostMapping("/{productId}/submit-review")
    public SubmitReviewResponse submitReview(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable String productId) {
        return inventoryService.submitReview(principal.userId(), productId);
    }

    @Operation(summary = "Xoá sản phẩm khỏi inventory của tôi")
    @DeleteMapping("/{productId}")
    public DeleteProductResponse deleteProduct(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable Long productId) {
        return inventoryService.deleteProduct(principal.userId(), productId);
    }
}
