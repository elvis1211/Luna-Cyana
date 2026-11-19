package com.nexus.backend.inventory.service;

import com.nexus.backend.inventory.dto.request.CreateProductRequest;
import com.nexus.backend.inventory.dto.request.UpdateProductRequest;
import com.nexus.backend.inventory.dto.response.CreateProductResponse;
import com.nexus.backend.inventory.dto.response.DeleteProductResponse;
import com.nexus.backend.inventory.dto.response.MyProductsResponse;
import com.nexus.backend.inventory.dto.response.SubmitReviewResponse;

/** Nghiệp vụ inventory của seller: xem/tìm/lọc, thêm và xoá sản phẩm. Mọi thao tác gắn với userId lấy từ token. */
public interface SellerInventoryService {

    /**
     * Act-01 (tất cả), Act-02 (mới nhất: sortBy=createdAt, order=desc — mặc định), Act-05 (keyword).
     * Tham số rỗng/null = không lọc. Sai định dạng -> ApiException 400.
     */
    default MyProductsResponse listMyProducts(Long userId, String keyword, String categoryId, String status,
                                              String sortBy, String order, int page, int size) {
        return listMyProducts(userId, keyword, categoryId, status, null, null, sortBy, order, page, size);
    }

    /**
     * Như trên, thêm lọc theo kênh bán (salesChannel: DIRECT_SALE | CONSIGNMENT) và trạng thái duyệt
     * (reviewStatus: DRAFT | PENDING_REVIEW | APPROVED | REJECTED). sortBy: createdAt | price | quantity.
     * Luôn chỉ trả sản phẩm của chính seller (userId lấy từ token); không ẩn hàng ký gửi đã duyệt.
     */
    MyProductsResponse listMyProducts(Long userId, String keyword, String categoryId, String status,
                                      String salesChannel, String reviewStatus,
                                      String sortBy, String order, int page, int size);

    /** Act-03: tạo sản phẩm (trạng thái DRAFT) và ghi vào inventory của seller. */
    CreateProductResponse addProduct(Long userId, CreateProductRequest request);

    /**
     * Sửa sản phẩm của seller. productId dạng "PRD-007" hoặc "7".
     * DRAFT/REJECTED: sửa trực tiếp. APPROVED: tạo product_revision + task PRODUCT_REVISION_REVIEW, bản đang bán không đổi (BR-MOD-02).
     * Lỗi: 404 (không có / của seller khác), 409 (PENDING_REVIEW, phiên đấu giá còn hiệu lực, đổi sales_channel,
     * đã có bản sửa chờ duyệt, số lượng thấp hơn phần giữ chỗ).
     */
    CreateProductResponse updateProduct(Long userId, String productId, UpdateProductRequest request);

    /**
     * Nộp sản phẩm lên duyệt: kiểm tra dữ liệu, đổi DRAFT/REJECTED thành PENDING_REVIEW và mở task REVIEW trong cùng một transaction.
     * Lỗi: 400 (productId sai), 404 (không có / của seller khác), 409 (không ở DRAFT/REJECTED, gồm nộp lần hai),
     * 422 (thiếu dữ liệu bắt buộc, kèm danh sách lỗi theo từng trường).
     */
    SubmitReviewResponse submitReview(Long userId, String productId);

    /** Act-04: xoá sản phẩm khỏi inventory của seller (404 nếu của seller khác, 409 nếu đang PENDING_REVIEW; xoá hẳn sản phẩm nếu không còn nơi nào dùng). */
    DeleteProductResponse deleteProduct(Long userId, Long productId);
}
