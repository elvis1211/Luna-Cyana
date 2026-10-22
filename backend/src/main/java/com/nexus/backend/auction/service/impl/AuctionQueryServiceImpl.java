package com.nexus.backend.auction.service.impl;

import com.nexus.backend.auction.dto.request.AuctionListFilter;
import com.nexus.backend.auction.dto.response.AuctionListItemResponse;
import com.nexus.backend.auction.dto.response.AuctionListResponse;
import com.nexus.backend.auction.dto.response.AuctionPriceRangeResponse;
import com.nexus.backend.auction.dto.response.AuctionTabCountsResponse;
import com.nexus.backend.auction.repository.AuctionListQueryRepository.ListPage;
import com.nexus.backend.auction.repository.AuctionListQueryRepository.ListRow;
import com.nexus.backend.auction.repository.AuctionListQueryRepository.PriceRange;
import com.nexus.backend.auction.repository.AuctionListQueryRepository.TabCounts;
import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.auction.service.AuctionQueryService;
import com.nexus.backend.auctiondeposit.repository.AuctionDepositRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.entity.ProductImage;
import com.nexus.backend.product.repository.ProductImageRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuctionQueryServiceImpl implements AuctionQueryService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final int MAX_KEYWORD_LENGTH = 100;
    private static final int MAX_KEYWORD_TERMS = 8;

    private static final String AUCTION_SCHEDULED = "SCHEDULED";
    private static final String AUCTION_ENDED = "ENDED";

    private final AuctionRepository auctionRepository;
    private final AuctionDepositRepository depositRepository;
    private final ProductImageRepository productImageRepository;

    public AuctionQueryServiceImpl(AuctionRepository auctionRepository,
                                   AuctionDepositRepository depositRepository,
                                   ProductImageRepository productImageRepository) {
        this.auctionRepository = auctionRepository;
        this.depositRepository = depositRepository;
        this.productImageRepository = productImageRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public AuctionListResponse listAuctions(String tab, String keyword, String categoryId,
                                            BigDecimal minPrice, BigDecimal maxPrice, String condition,
                                            String sort, int page, int pageSize) {
        AuctionListFilter filter = toFilter(tab, keyword, categoryId, minPrice, maxPrice, condition, sort, page, pageSize);
        ListPage result = auctionRepository.searchLiveAuctions(filter, OffsetDateTime.now(ZoneOffset.UTC));
        return new AuctionListResponse(toItems(result.rows()), filter.page(), filter.pageSize(), result.total());
    }

    @Override
    @Transactional(readOnly = true)
    public AuctionTabCountsResponse countTabs(String keyword, String categoryId,
                                              BigDecimal minPrice, BigDecimal maxPrice, String condition) {
        AuctionListFilter filter = toFilter(null, keyword, categoryId, minPrice, maxPrice, condition, null, 1, 1);
        TabCounts c = auctionRepository.countByTab(filter, OffsetDateTime.now(ZoneOffset.UTC));
        return new AuctionTabCountsResponse(c.liveNow(), c.endingSoon(), c.upcoming(), c.mostPopular(), c.ended());
    }

    @Override
    @Transactional(readOnly = true)
    public AuctionPriceRangeResponse priceRange(String tab, String keyword, String categoryId, String condition) {
        AuctionListFilter filter = toFilter(tab, keyword, categoryId, null, null, condition, null, 1, 1);
        PriceRange r = auctionRepository.priceRange(filter, OffsetDateTime.now(ZoneOffset.UTC));
        return new AuctionPriceRangeResponse(r.minPrice(), r.maxPrice(), r.total());
    }

    // ───────────────────────── nội bộ ─────────────────────────

    private static AuctionListFilter toFilter(String tab, String keyword, String categoryId,
                                              BigDecimal minPrice, BigDecimal maxPrice, String condition,
                                              String sort, int page, int pageSize) {
        if (page < 1 || pageSize < 1) {
            throw invalidFilter();
        }
        if ((minPrice != null && minPrice.signum() < 0)
                || (maxPrice != null && maxPrice.signum() < 0)
                || (minPrice != null && maxPrice != null && minPrice.compareTo(maxPrice) > 0)) {
            throw invalidFilter();
        }
        Long category = null;
        if (categoryId != null && !categoryId.isBlank()) {
            category = PublicId.parse(PublicId.CATEGORY, categoryId);
            if (category == null) {
                throw invalidFilter();
            }
        }
        AuctionListFilter.Sort s = parseEnum(AuctionListFilter.Sort.class, sort);
        return new AuctionListFilter(
                parseEnum(AuctionListFilter.Tab.class, tab),
                parseKeywords(keyword),
                category,
                minPrice,
                maxPrice,
                parseEnum(AuctionListFilter.Condition.class, condition),
                s == null ? AuctionListFilter.Sort.ENDING_SOONEST : s,
                page,
                Math.min(pageSize, MAX_PAGE_SIZE));
    }

    /**
     * Act-02: tách keyword thành các từ (viết thường, bỏ trùng, giữ thứ tự).
     * Rỗng -> không tìm; dài quá {@value #MAX_KEYWORD_LENGTH} ký tự -> 400; chỉ lấy {@value #MAX_KEYWORD_TERMS} từ đầu.
     */
    private static List<String> parseKeywords(String keyword) {
        if (keyword == null || keyword.isBlank()) {
            return List.of();
        }
        String kw = keyword.strip();
        if (kw.length() > MAX_KEYWORD_LENGTH) {
            throw invalidFilter();
        }
        return Arrays.stream(kw.toLowerCase(Locale.ROOT).split("\\s+"))
                .distinct()
                .limit(MAX_KEYWORD_TERMS)
                .toList();
    }

    /** Rỗng -> null; không thuộc enum -> 400. */
    private static <E extends Enum<E>> E parseEnum(Class<E> type, String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return Enum.valueOf(type, value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw invalidFilter();
        }
    }

    private static ApiException invalidFilter() {
        return new ApiException(HttpStatus.BAD_REQUEST, "Invalid filter");
    }

    /** Ghép thêm product/category, ảnh, số lượt đăng ký cho các dòng của trang hiện tại (mỗi loại 1 query). */
    private List<AuctionListItemResponse> toItems(List<ListRow> rows) {
        if (rows.isEmpty()) {
            return List.of();
        }
        Set<Long> auctionIds = rows.stream().map(ListRow::auctionId).collect(Collectors.toSet());
        Map<Long, Auction> auctions = auctionRepository.findAllWithProductByIdIn(auctionIds).stream()
                .collect(Collectors.toMap(Auction::getAuctionId, Function.identity()));

        Set<Long> productIds = auctions.values().stream()
                .map(a -> a.getProduct().getProductId())
                .collect(Collectors.toSet());
        Map<Long, String> images = new HashMap<>();
        for (ProductImage img : productImageRepository.findByProductIds(productIds)) {
            images.putIfAbsent(img.getProduct().getProductId(), img.getImageUrl()); // ảnh chính đứng đầu
        }

        Map<Long, Long> registrations = new HashMap<>();
        depositRepository.countRegistrations(auctionIds)
                .forEach(r -> registrations.put(r.getAuctionId(), r.getRegistrations()));

        return rows.stream().map(row -> {
            Auction a = auctions.get(row.auctionId());
            Product product = a.getProduct();
            boolean scheduled = AUCTION_SCHEDULED.equals(a.getStatus());
            boolean ended = AUCTION_ENDED.equals(a.getStatus());
            return new AuctionListItemResponse(
                    PublicId.format(PublicId.AUCTION, a.getAuctionId()),
                    PublicId.format(PublicId.PRODUCT, product.getProductId()),
                    String.format(Locale.ROOT, "%03d", a.getAuctionId()),
                    product.getProductName(),
                    PublicId.format(PublicId.CATEGORY, product.getCategory().getCategoryId()),
                    product.getCategory().getCategoryName(),
                    images.get(product.getProductId()),
                    normalizeCondition(product.getProductCondition()),
                    a.getStatus(),
                    row.currentPrice(),
                    a.getStartPrice(),
                    a.getStartTime().toInstant(),
                    a.getEndTime().toInstant(),
                    row.bidCount(),
                    0,      // chưa có cột lưu số phút gia hạn anti-sniping
                    null,   // chưa có cột estimate
                    null,
                    scheduled ? registrations.getOrDefault(a.getAuctionId(), 0L) : 0L,
                    ended ? hammerPrice(a, row) : null,
                    false); // chưa có bảng watchlist
        }).toList();
    }

    /** Giá búa đã chốt; phiên chưa được scheduler ghi thì lấy bid cao nhất; không có bid nào thì không có giá búa. */
    private static BigDecimal hammerPrice(Auction a, ListRow row) {
        if (a.getHammerPrice() != null) {
            return a.getHammerPrice();
        }
        return row.bidCount() > 0 ? row.currentPrice() : null;
    }

    /** "Very Good" -> VERY_GOOD, giống cách so khớp trong query. */
    private static String normalizeCondition(String condition) {
        if (condition == null || condition.isBlank()) {
            return null;
        }
        return condition.trim().replace(' ', '_').replace('-', '_').toUpperCase(Locale.ROOT);
    }
}
