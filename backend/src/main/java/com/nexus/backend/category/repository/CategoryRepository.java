package com.nexus.backend.category.repository;

import com.nexus.backend.category.entity.Category;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface CategoryRepository extends JpaRepository<Category, Long> {

    /** Mọi danh mục theo trạng thái, thứ tự cố định theo id (V23_1 chèn 15 danh mục theo đúng thứ tự spec). */
    List<Category> findByStatusOrderByCategoryIdAsc(String status);

    /**
     * Danh sách danh mục: {@code status} null = mọi trạng thái; {@code pattern} là mẫu LIKE đã escape
     * (viết thường, "%" = không tìm), khớp tên hoặc mô tả.
     */
    @Query("""
            select c from Category c
            where (:status is null or c.status = :status)
              and (lower(c.categoryName) like :pattern escape '\\'
                   or lower(coalesce(c.description, '')) like :pattern escape '\\')
            """)
    Page<Category> search(@Param("status") String status, @Param("pattern") String pattern, Pageable pageable);
}
