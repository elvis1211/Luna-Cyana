package com.nexus.backend.product.controller;

import com.nexus.backend.product.dto.response.ProductDetailResponse;
import com.nexus.backend.product.service.ProductService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint: /api/v1/product — phần phục vụ người mua (trang lot). Phần của seller nằm ở SellerInventoryController. */
@RestController
@RequestMapping("/api/v1/product")
@Tag(name = "Product", description = "Chi tiết sản phẩm cho người mua")
public class ProductController {

    private final ProductService productService;

    public ProductController(ProductService productService) {
        this.productService = productService;
    }

    @Operation(summary = "Chi tiết sản phẩm (trang lot)",
            description = "productId dạng PRD-007 hoặc 7. Chỉ trả khi sản phẩm ACTIVE hoặc đang có phiên đấu giá "
                    + "SCHEDULED/ACTIVE/ENDED; ngược lại 404. images: ảnh chính đứng đầu.")
    @GetMapping("/{productId}")
    public ProductDetailResponse detail(@PathVariable String productId) {
        return productService.getProductDetail(productId);
    }
}
