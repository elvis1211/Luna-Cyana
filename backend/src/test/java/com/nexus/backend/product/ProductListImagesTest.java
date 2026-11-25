package com.nexus.backend.product;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;

import com.nexus.backend.category.entity.Category;
import com.nexus.backend.inventory.repository.InventoryRepository;
import com.nexus.backend.product.dto.request.ProductListFilter;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.entity.ProductImage;
import com.nexus.backend.product.repository.ProductImageRepository;
import com.nexus.backend.product.repository.ProductRepository;
import com.nexus.backend.product.service.impl.ProductServiceImpl;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import tools.jackson.databind.ObjectMapper;

@ExtendWith(MockitoExtension.class)
class ProductListImagesTest {
    @Mock ProductRepository products;
    @Mock ProductImageRepository images;
    @Mock InventoryRepository inventory;

    @Test
    void publicListReturnsEachProductsOwnCoverAndNullForMissingImage() {
        Product vase = product(1), silver = product(2), missing = product(3);
        when(products.searchPublicProducts(anyString(), anyBoolean(), anyList(), anyLong(), anyString(),
                any(), any(), any(Pageable.class))).thenReturn(new PageImpl<>(List.of(vase, silver, missing)));
        when(images.findByProductIds(anyCollection())).thenReturn(List.of(
                image(vase, "/images/vase.jpg"), image(silver, "/images/silver.jpg"), image(vase, "/images/vase-back.jpg")));
        var service = new ProductServiceImpl(products, images, inventory);
        var response = service.listPublicProducts(new ProductListFilter(null, null, null, null, null, null, null, 1, 12));
        var json = new ObjectMapper().valueToTree(response);
        assertNotNull(json.path("items").get(0).get("imageUrl"), "List API must include imageUrl for the product card");
        assertEquals("/images/vase.jpg", json.path("items").get(0).path("imageUrl").asText());
        assertEquals("/images/silver.jpg", json.path("items").get(1).path("imageUrl").asText());
        assertTrue(json.path("items").get(2).path("imageUrl").isNull());
    }

    private Product product(long id) {
        var category = new Category(); category.setCategoryId(8L);
        var p = new Product(); p.setProductId(id); p.setCategory(category); p.setProductName("Item " + id);
        p.setPrice(BigDecimal.TEN); p.setStatus("ACTIVE"); p.setCreatedAt(OffsetDateTime.now());
        return p;
    }

    private ProductImage image(Product product, String url) {
        var image = new ProductImage(); image.setProduct(product); image.setImageUrl(url); return image;
    }
}
