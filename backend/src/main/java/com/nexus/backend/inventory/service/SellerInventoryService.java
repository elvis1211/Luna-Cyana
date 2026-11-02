package com.nexus.backend.inventory.service;

import com.nexus.backend.inventory.dto.request.CreateProductRequest;
import com.nexus.backend.inventory.dto.request.UpdateProductRequest;
import com.nexus.backend.inventory.dto.response.CreateProductResponse;
import com.nexus.backend.inventory.dto.response.DeleteProductResponse;
import com.nexus.backend.inventory.dto.response.MyProductsResponse;

/** Nghiệp vụ inventory của seller: xem/tìm/lọc, thêm và xoá sản phẩm. Mọi thao tác gắn với userId lấy từ token. */
public interface SellerInventoryService {

    /**
     * Act-01 (tất cả), Act-02 (mới nhất: sortBy=createdAt, order=desc — mặc định), Act-05 (keyword).
     * Tham số rỗng/null = không lọc. Sai định dạng -> ApiException 400.
     */
    MyProductsResponse listMyProducts(Long userId, String keyword, String categoryId, String status,
                                      String sortBy, String order, int page, int size);

    /** Act-03: tạo sản phẩm (trạng thái DRAFT) và ghi vào inventory của seller. */
    CreateProductResponse addProduct(Long userId, CreateProductRequest request);

    /** Sửa sản phẩm của seller; không sửa được khi sản phẩm đang trong phiên đấu giá còn hiệu lực. productId dạng "PRD-007" hoặc "7". */
    CreateProductResponse updateProduct(Long userId, String productId, UpdateProductRequest request);

    /** Act-04: xoá sản phẩm khỏi inventory của seller (và xoá hẳn sản phẩm nếu không còn nơi nào dùng). */
    DeleteProductResponse deleteProduct(Long userId, Long productId);
}
