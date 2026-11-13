package com.nexus.backend.inventory.repository;

import com.nexus.backend.inventory.entity.Inventory;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InventoryRepository extends JpaRepository<Inventory, Long> {

    /** Các dòng tồn kho của một seller cho một sản phẩm (có thể nhiều dòng nếu nhiều kho/SKU). */
    List<Inventory> findByUserUserIdAndProductProductId(Long userId, Long productId);

    /** Các dòng tồn kho của một seller cho nhiều sản phẩm (tính tổng số lượng cho danh sách, tránh N+1). */
    List<Inventory> findByUserUserIdAndProductProductIdIn(Long userId, Collection<Long> productIds);

    /** Seller này có dòng tồn kho cho sản phẩm không (= là chủ sản phẩm). */
    boolean existsByUserUserIdAndProductProductId(Long userId, Long productId);

    /** Còn dòng tồn kho nào (của bất kỳ ai) trỏ tới sản phẩm này không. */
    boolean existsByProductProductId(Long productId);

    /** Các dòng tồn kho của một sản phẩm kèm kho (dòng tạo sớm nhất trước) — lấy seller và nơi lưu giữ cho trang lot. */
    @Query("select i from Inventory i join fetch i.warehouse where i.product.productId = :productId order by i.inventoryId")
    List<Inventory> findByProductWithWarehouse(@Param("productId") Long productId);
}
