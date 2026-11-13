package com.nexus.backend.category.service.impl;

import com.nexus.backend.category.dto.response.CategoryListResponse;
import com.nexus.backend.category.dto.response.CategoryResponse;
import com.nexus.backend.category.repository.CategoryRepository;
import com.nexus.backend.category.service.CategoryService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.category.entity.Category;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CategoryServiceImpl implements CategoryService {

    private static final int MAX_PAGE_SIZE = 100;
    private static final int MAX_KEYWORD_LENGTH = 100;
    private static final String ACTIVE = "ACTIVE";
    private static final Set<String> STATUSES = Set.of(ACTIVE, "INACTIVE");

    private final CategoryRepository categoryRepository;

    public CategoryServiceImpl(CategoryRepository categoryRepository) {
        this.categoryRepository = categoryRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public CategoryListResponse listCategories(String keyword, String status, String sortBy, String order,
                                               int page, int size) {
        if (page < 1 || size < 1) {
            throw invalidData();
        }
        int pageSize = Math.min(size, MAX_PAGE_SIZE);
        boolean standardOrder = (keyword == null || keyword.isBlank()) && (status == null || status.isBlank())
                && (sortBy == null || sortBy.isBlank()) && (order == null || order.isBlank());

        String st = null;
        if (status != null && !status.isBlank()) {
            st = status.trim().toUpperCase(Locale.ROOT);
            if (!STATUSES.contains(st)) {
                throw invalidData();
            }
        }

        String pattern = "%";
        if (keyword != null && !keyword.isBlank()) {
            String kw = keyword.strip();
            if (kw.length() > MAX_KEYWORD_LENGTH) {
                throw invalidData();
            }
            pattern = "%" + escapeLike(kw.toLowerCase(Locale.ROOT)) + "%";
        }

        Page<Category> result = categoryRepository.search(standardOrder ? ACTIVE : st, pattern,
                PageRequest.of(page - 1, pageSize, standardOrder ? Sort.by("categoryId") : toSort(sortBy, order)));
        return new CategoryListResponse(page, pageSize, result.getTotalElements(),
                result.getContent().stream().map(CategoryServiceImpl::toResponse).toList());
    }

    @Override
    @Transactional(readOnly = true)
    public CategoryListResponse listAllActiveCategories() {
        List<CategoryResponse> items = categoryRepository.findByStatusOrderByCategoryIdAsc(ACTIVE).stream()
                .map(CategoryServiceImpl::toResponse)
                .toList();
        return new CategoryListResponse(1, items.size(), items.size(), items);
    }

    /** Mặc định categoryName ASC (CATEGORY_DEFAULT_SORT=NAME_ASC); id luôn là khoá phụ để phân trang ổn định. */
    private static Sort toSort(String sortBy, String order) {
        Sort.Direction direction;
        if (order == null || order.isBlank() || order.trim().equalsIgnoreCase("asc")) {
            direction = Sort.Direction.ASC;
        } else if (order.trim().equalsIgnoreCase("desc")) {
            direction = Sort.Direction.DESC;
        } else {
            throw invalidData();
        }

        String field;
        if (sortBy == null || sortBy.isBlank() || sortBy.trim().equals("categoryName")) {
            field = "categoryName";
        } else if (sortBy.trim().equals("categoryId")) {
            field = "categoryId";
        } else {
            throw invalidData();
        }
        Sort sort = Sort.by(direction, field);
        return field.equals("categoryId") ? sort : sort.and(Sort.by(Sort.Direction.ASC, "categoryId"));
    }

    private static CategoryResponse toResponse(Category c) {
        return new CategoryResponse(
                PublicId.format(PublicId.CATEGORY, c.getCategoryId()),
                c.getCategoryName(),
                c.getDescription(),
                c.getStatus());
    }

    private static String escapeLike(String s) {
        return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    private static ApiException invalidData() {
        return new ApiException(HttpStatus.BAD_REQUEST, "Invalid data");
    }
}
