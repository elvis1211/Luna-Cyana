package com.nexus.backend.inventory;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.when;

import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.category.entity.Category;
import com.nexus.backend.category.repository.CategoryRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.inventory.dto.request.CreateProductRequest;
import com.nexus.backend.inventory.dto.request.UpdateProductRequest;
import com.nexus.backend.inventory.entity.Inventory;
import com.nexus.backend.inventory.entity.Warehouse;
import com.nexus.backend.inventory.repository.InventoryRepository;
import com.nexus.backend.inventory.repository.WarehouseRepository;
import com.nexus.backend.inventory.service.impl.SellerInventoryServiceImpl;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.enums.SalesChannel;
import com.nexus.backend.product.repository.ProductImageRepository;
import com.nexus.backend.product.repository.ProductRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.http.HttpStatus;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class SellerInventoryUpdateTest {

    private static final Long SELLER = 5L;
    private static final Long PRODUCT = 6L;
    private static final String VALID_DESCRIPTION = "A".repeat(25);

    @Mock private ProductRepository productRepository;
    @Mock private ProductImageRepository productImageRepository;
    @Mock private InventoryRepository inventoryRepository;
    @Mock private WarehouseRepository warehouseRepository;
    @Mock private CategoryRepository categoryRepository;
    @Mock private UserRepository userRepository;
    @InjectMocks private SellerInventoryServiceImpl service;

    private Product product;
    private Inventory inventory;

    @BeforeEach
    void setUp() {
        Category category = new Category();
        category.setCategoryId(1L);
        category.setStatus("ACTIVE");
        product = new Product();
        product.setProductId(PRODUCT);
        product.setShippingWeightGrams(750); product.setShippingLengthCm(25); product.setShippingWidthCm(18); product.setShippingHeightCm(12);
        product.setCategory(category);
        product.setProductName("Old name");
        product.setPrice(BigDecimal.ONE);
        product.setStatus("ACTIVE");
        product.setCreatedAt(OffsetDateTime.now());
        Warehouse warehouse = new Warehouse();
        warehouse.setWarehouseId(1L);
        inventory = new Inventory();
        inventory.setInventoryId(1L);
        inventory.setWarehouse(warehouse);
        inventory.setProduct(product);
        inventory.setSku("SKU-6");
        inventory.setTotalQuantity(3);
        inventory.setReservedQuantity(2);
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));
        when(productRepository.findByIdForUpdate(PRODUCT)).thenReturn(Optional.of(product));
        when(inventoryRepository.findByUserUserIdAndProductProductId(SELLER, PRODUCT)).thenReturn(List.of(inventory));
        when(productRepository.findProductIdsWithAuctionStatus(anyList(), anyList())).thenReturn(List.of());
    }

    private static UpdateProductRequest update(String description, int quantity) {
        return new UpdateProductRequest("1", " New name ", "Good", "Rolex", description, BigDecimal.TEN, quantity);
    }

    private void assertRefused(HttpStatus expected, UpdateProductRequest request) {
        ApiException ex = assertThrows(ApiException.class, () -> service.updateProduct(SELLER, String.valueOf(PRODUCT), request));
        assertEquals(expected, ex.getStatus());
    }

    @Test
    @DisplayName("Sửa thành công: lưu đủ các trường")
    void updatesFields() {
        service.updateProduct(SELLER, "6", update("  " + VALID_DESCRIPTION + "  ", 5));
        assertEquals("New name", product.getProductName());
        assertEquals(VALID_DESCRIPTION, product.getDescription());
        assertEquals(BigDecimal.TEN, product.getPrice());
        assertEquals(5, inventory.getTotalQuantity());
    }

    @ParameterizedTest
    @ValueSource(ints = {25, 2000})
    @DisplayName("Mô tả đúng 25 hoặc 2000 ký tự: hợp lệ")
    void acceptsBoundaryLengths(int length) {
        service.updateProduct(SELLER, "6", update("A".repeat(length), 5));
        assertEquals(length, product.getDescription().length());
    }

    @ParameterizedTest
    @ValueSource(ints = {24, 2001})
    @DisplayName("Bản nháp có thể lưu mô tả ngoài 25-2000 ký tự")
    void savesDraftDescriptionBeforeSubmission(int length) {
        String description = "A".repeat(length);
        product.setSalesChannel(SalesChannel.DIRECT_SALE);
        assertEquals(description, service.updateProduct(SELLER, "6", update(description, 5)).description());
    }

    @Test
    @DisplayName("Kho Ký Gửi không nhập giá: tạo mới lưu 0, sửa giữ giá cũ; Kho Mua ngay thiếu giá thì bị từ chối")
    void consignmentNeedsNoPriceButDirectSaleDoes() {
        when(warehouseRepository.findById(1L)).thenReturn(Optional.of(inventory.getWarehouse()));
        when(productRepository.save(any(Product.class))).thenAnswer(call -> {
            Product created = call.getArgument(0);
            created.setProductId(8L);
            return created;
        });
        when(inventoryRepository.save(any(Inventory.class))).thenAnswer(call -> call.getArgument(0));
        var consignment = new CreateProductRequest("1", "Name", "Good", null, " Short ", null,
                1L, null, 1, null, SalesChannel.CONSIGNMENT, null);
        assertEquals(0, BigDecimal.ZERO.compareTo(service.addProduct(SELLER, consignment).price()));

        product.setSalesChannel(SalesChannel.CONSIGNMENT);
        service.updateProduct(SELLER, "6", new UpdateProductRequest("1", "New name", "Good", "Rolex", "Like new", null, 5));
        assertEquals(BigDecimal.ONE, product.getPrice());

        product.setSalesChannel(SalesChannel.DIRECT_SALE);
        var direct = new CreateProductRequest("1", "Name", "Good", null, VALID_DESCRIPTION, null,
                1L, null, 1, null, SalesChannel.DIRECT_SALE, null);
        assertThrows(com.nexus.backend.common.exception.FieldValidationException.class, () -> service.addProduct(SELLER, direct));
        assertThrows(com.nexus.backend.common.exception.FieldValidationException.class,
                () -> service.updateProduct(SELLER, "6", new UpdateProductRequest("1", "New name", "Good", "Rolex", VALID_DESCRIPTION, null, 5)));
    }

    @Test
    void consignmentCanBeCreatedAndEditedWithShortDescription() {
        Warehouse warehouse = inventory.getWarehouse();
        when(warehouseRepository.findById(1L)).thenReturn(Optional.of(warehouse));
        when(productRepository.save(any(Product.class))).thenAnswer(call -> {
            Product created = call.getArgument(0);
            created.setProductId(7L);
            return created;
        });
        when(inventoryRepository.save(any(Inventory.class))).thenAnswer(call -> call.getArgument(0));
        var create = new CreateProductRequest("1", "Name", "Good", null, " Short ", BigDecimal.TEN,
                1L, null, 1, null, SalesChannel.CONSIGNMENT, null);
        assertEquals("Short", service.addProduct(SELLER, create).description());

        product.setSalesChannel(SalesChannel.CONSIGNMENT);
        assertEquals("Like new", service.updateProduct(SELLER, "6", update(" Like new ", 5)).description());
    }

    @Test
    @DisplayName("Mô tả chỉ có khoảng trắng: 400")
    void rejectsPaddedDescription() {
        assertRefused(HttpStatus.BAD_REQUEST, update(" ".repeat(30), 5));
    }

    @Test
    @DisplayName("Không phải chủ sản phẩm: 404 (AC-04, trước đây là 403)")
    void notOwner() {
        when(inventoryRepository.findByUserUserIdAndProductProductId(SELLER, PRODUCT)).thenReturn(List.of());
        assertRefused(HttpStatus.NOT_FOUND, update(VALID_DESCRIPTION, 5));
    }

    @Test
    @DisplayName("Không có sản phẩm: 404")
    void missing() {
        when(productRepository.findByIdForUpdate(PRODUCT)).thenReturn(Optional.empty());
        assertRefused(HttpStatus.NOT_FOUND, update(VALID_DESCRIPTION, 5));
    }

    @Test
    @DisplayName("Sản phẩm đang trong phiên đấu giá: 409")
    void liveAuction() {
        when(productRepository.findProductIdsWithAuctionStatus(anyList(), anyList())).thenReturn(List.of(PRODUCT));
        assertRefused(HttpStatus.CONFLICT, update(VALID_DESCRIPTION, 5));
    }

    @Test
    @DisplayName("Số lượng thấp hơn phần đang giữ chỗ: 409")
    void quantityBelowReserved() {
        assertRefused(HttpStatus.CONFLICT, update(VALID_DESCRIPTION, 1));
    }
}
