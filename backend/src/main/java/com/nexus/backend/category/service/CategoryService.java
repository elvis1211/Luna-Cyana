package com.nexus.backend.category.service;

import com.nexus.backend.category.dto.response.CategoryListResponse;

public interface CategoryService {

    /**
     * Danh sách danh mục (dropdown All Categories trên trang Live Auctions — Act-03).
     * keyword: tìm theo tên/mô tả; status: ACTIVE|INACTIVE; sortBy: categoryName (mặc định) | categoryId;
     * order: asc (mặc định) | desc; page bắt đầu từ 1.
     */
    CategoryListResponse listCategories(String keyword, String status, String sortBy, String order, int page, int size);

    /**
     * Toàn bộ danh mục đang dùng (status ACTIVE), không phân trang và không giới hạn số lượng,
     * thứ tự cố định theo categoryId tăng dần. DB đúng (V23_1 + V27) thì trả đúng 15 danh mục (BR-CAT-01).
     */
    CategoryListResponse listAllActiveCategories();
}
