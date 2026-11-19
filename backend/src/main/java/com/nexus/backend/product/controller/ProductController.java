package com.nexus.backend.product.controller;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.product.dto.request.ProductListFilter;
import com.nexus.backend.product.dto.response.ProductDetailResponse;
import com.nexus.backend.product.dto.response.ProductListResponse;
import com.nexus.backend.product.service.ProductService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint: /api/v1/product — chi tiết sản phẩm cho trang lot của người mua và trang Item Details của seller. Phần còn lại của seller nằm ở SellerInventoryController. */
@RestController
@RequestMapping("/api/v1/product")
@Tag(name = "Product", description = "Chi tiết sản phẩm cho người mua")
public class ProductController {

    private final ProductService productService;

    public ProductController(ProductService productService) {
        this.productService = productService;
    }

    @Operation(summary = "Danh sách Mua ngay: sản phẩm ACTIVE, đã duyệt và thuộc kênh DIRECT_SALE")
    @GetMapping("/product_list")
    public ProductListResponse list(@ModelAttribute ProductListFilter filter) {
        return productService.listPublicProducts(filter);
    }

    @Operation(summary = "Chi tiết sản phẩm (trang lot)",
            description = "productId dạng PRD-007 hoặc 7. Chỉ trả khi sản phẩm ACTIVE hoặc đang có phiên đấu giá "
                    + "SCHEDULED/ACTIVE/ENDED; ngược lại 404. images: ảnh chính đứng đầu. "
                    + "Chủ sản phẩm (seller) xem được mọi trạng thái, kèm totalQuantity và hasActiveAuction.")
    @GetMapping("/{productId}")
    public ProductDetailResponse detail(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable String productId) {
        return productService.getProductDetail(principal == null ? null : principal.userId(), productId);
    }
}
