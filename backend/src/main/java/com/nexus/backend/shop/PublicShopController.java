package com.nexus.backend.shop;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint: /api/v1/sellers — trang cửa hàng công khai của người bán (không cần đăng nhập). */
@RestController
@RequestMapping("/api/v1/sellers")
@Tag(name = "Shop", description = "Trang cửa hàng công khai của người bán")
public class PublicShopController {

    private final PublicShopService shops;

    public PublicShopController(PublicShopService shops) {
        this.shops = shops;
    }

    @Operation(summary = "Hồ sơ cửa hàng: tên, ảnh, điểm uy tín Seller, đánh giá và số liệu bán hàng",
            description = "sellerId dạng USR-007 hoặc 7. Không phải người bán hoặc tài khoản bị khoá -> 404. "
                    + "Sản phẩm: GET /product/product_list?sellerId=; phiên: GET /auction/auction_list?seller_id=.")
    @GetMapping("/{sellerId}/profile")
    public Map<String, Object> profile(@PathVariable String sellerId) {
        return shops.profile(sellerId);
    }
}
