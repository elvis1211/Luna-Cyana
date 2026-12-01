package com.nexus.backend.auction.service.impl;

import com.nexus.backend.auction.dto.request.AuctionListFilter;
import com.nexus.backend.auction.dto.response.AuctionDetailResponse;
import com.nexus.backend.auction.dto.response.AuctionListItemResponse;
import com.nexus.backend.auction.dto.response.AuctionListResponse;
import com.nexus.backend.auction.dto.response.AuctionPriceRangeResponse;
import com.nexus.backend.auction.dto.response.AuctionTabCountsResponse;
import com.nexus.backend.auction.dto.response.HomeStatsResponse;
import com.nexus.backend.auction.dto.response.RecentResultItemResponse;
import com.nexus.backend.auction.dto.response.RecentResultsResponse;
import com.nexus.backend.auction.repository.AuctionListQueryRepository.ListPage;
import com.nexus.backend.auction.repository.AuctionListQueryRepository.ListRow;
import com.nexus.backend.auction.repository.AuctionListQueryRepository.PriceRange;
import com.nexus.backend.auction.repository.AuctionListQueryRepository.SearchDoc;
import com.nexus.backend.auction.repository.AuctionListQueryRepository.TabCounts;
import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.auction.repository.AuctionRepository.AuctionBidStatView;
import com.nexus.backend.auction.service.AuctionQueryService;
import com.nexus.backend.auctiondeposit.repository.AuctionDepositRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.search.TextSearch;
import com.nexus.backend.common.util.BidIncrements;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.inventory.entity.Inventory;
import com.nexus.backend.inventory.repository.InventoryRepository;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.entity.ProductImage;
import com.nexus.backend.product.repository.ProductImageRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuctionQueryServiceImpl implements AuctionQueryService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final int MAX_KEYWORD_LENGTH = 100;
    private static final int MAX_KEYWORD_TERMS = TextSearch.MAX_TERMS;
    /** Số lot khớp từ khoá tối đa được giữ (điểm cao nhất) — giới hạn danh sách id đưa vào câu SQL. */
    private static final int MAX_SEARCH_HITS = 1000;
    /** Trường để chấm điểm tìm kiếm, tên nặng nhất. Trường đầu tiên được cộng điểm khi khớp nguyên cụm. */
    private static final List<TextSearch.Field<SearchDoc>> SEARCH_FIELDS = List.of(
            new TextSearch.Field<>(SearchDoc::productName, 3.0),
            new TextSearch.Field<>(SearchDoc::productBranch, 2.0),
            new TextSearch.Field<>(SearchDoc::categoryName, 1.0),
            new TextSearch.Field<>(SearchDoc::description, 0.8));
    private static final int MAX_RECENT_RESULTS = 12;
    private static final int MAX_TRENDING_LOTS = 12;
    /** Cùng user mở lại lot trong khoảng này chỉ tính 1 lượt xem (chống F5 / refresh làm tăng view). */
    private static final int VIEW_DEDUP_MINUTES = 30;

    private static final String AUCTION_SCHEDULED = "SCHEDULED";
    private static final String AUCTION_ENDED = "ENDED";

    private final AuctionRepository auctionRepository;
    private final AuctionDepositRepository depositRepository;
    private final ProductImageRepository productImageRepository;
    private final InventoryRepository inventoryRepository;

    public AuctionQueryServiceImpl(AuctionRepository auctionRepository,
                                   AuctionDepositRepository depositRepository,
                                   ProductImageRepository productImageRepository,
                                   InventoryRepository inventoryRepository) {
        this.auctionRepository = auctionRepository;
        this.depositRepository = depositRepository;
        this.productImageRepository = productImageRepository;
        this.inventoryRepository = inventoryRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public AuctionListResponse listAuctions(String tab, String keyword, String categoryId,
                                            BigDecimal minPrice, BigDecimal maxPrice, String condition,
                                            String sort, int page, int pageSize, String sellerId, String serviceType) {
        AuctionListFilter base = toFilter(tab, keyword, categoryId, minPrice, maxPrice, condition, sort, page, pageSize);
        Long seller = null;
        if (sellerId != null && !sellerId.isBlank()) {
            seller = PublicId.parse(PublicId.USER, sellerId.trim());
            if (seller == null || seller < 1) {
                throw invalidFilter();
            }
        }
        AuctionListFilter filter = new AuctionListFilter(base.tab(), base.keywords(), base.categoryId(), base.minPrice(),
                base.maxPrice(), base.condition(), base.sort(), base.page(), base.pageSize(), seller, null, serviceType(serviceType));
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        Searched searched = applyKeywordSearch(filter);
        if (searched.scores() != null && filter.sort() == AuctionListFilter.Sort.RELEVANCE) {
            return listByRelevance(searched, filter.page(), filter.pageSize(), now);
        }
        ListPage result = auctionRepository.searchLiveAuctions(searched.filter(), now);
        return new AuctionListResponse(toItems(result.rows()), filter.page(), filter.pageSize(), result.total());
    }

    /**
     * Sắp theo điểm BM25: lấy hết các lot đã khớp mà vẫn qua các bộ lọc còn lại (tab, giá, danh mục…),
     * sắp lại theo điểm giảm dần (bằng điểm giữ thứ tự ENDING_SOONEST của DB) rồi cắt trang.
     */
    private AuctionListResponse listByRelevance(Searched searched, int page, int pageSize, OffsetDateTime now) {
        Map<Long, Double> scores = searched.scores();
        if (scores.isEmpty()) {
            return new AuctionListResponse(List.of(), page, pageSize, 0);
        }
        List<ListRow> all = new ArrayList<>(
                auctionRepository.searchLiveAuctions(searched.filter().withPage(1, scores.size()), now).rows());
        all.sort(Comparator.comparingDouble((ListRow r) -> scores.getOrDefault(r.auctionId(), 0.0)).reversed());
        int from = Math.min((page - 1) * pageSize, all.size());
        int to = Math.min(from + pageSize, all.size());
        return new AuctionListResponse(toItems(all.subList(from, to)), page, pageSize, all.size());
    }

    /** Kết quả chấm điểm: bộ lọc đã thay keywords bằng danh sách lot khớp; scores null = không có từ khoá. */
    private record Searched(AuctionListFilter filter, Map<Long, Double> scores) {
    }

    /**
     * Act-02 search: chấm điểm BM25F + fuzzy (bỏ dấu, chịu lỗi gõ, gõ dở) trên tên / hãng / danh mục / mô tả,
     * cộng điểm lớn khi từ khoá là mã lot (AUC-007 / #007 / 7). Giữ tối đa {@value #MAX_SEARCH_HITS} lot điểm cao nhất.
     */
    private Searched applyKeywordSearch(AuctionListFilter f) {
        if (f.keywords().isEmpty()) {
            return new Searched(f, null);
        }
        List<SearchDoc> docs = auctionRepository.searchDocs();
        if (f.onlyAuctionIds() != null) {
            Set<Long> allowed = new HashSet<>(f.onlyAuctionIds());
            docs = docs.stream().filter(d -> allowed.contains(d.auctionId())).toList();
        }
        Map<String, Long> lotCodes = new HashMap<>();
        for (String k : f.keywords()) {
            Long id = PublicId.parse(PublicId.AUCTION, k.startsWith("#") ? k.substring(1) : k);
            if (id != null) {
                lotCodes.put(k, id);
            }
        }
        List<TextSearch.Hit<SearchDoc>> hits = TextSearch.byScore(TextSearch.search(
                String.join(" ", f.keywords()), docs, SEARCH_FIELDS,
                (raw, d) -> d.auctionId().equals(lotCodes.get(raw))));
        Map<Long, Double> scores = new LinkedHashMap<>();
        for (TextSearch.Hit<SearchDoc> h : hits.subList(0, Math.min(hits.size(), MAX_SEARCH_HITS))) {
            scores.put(h.item().auctionId(), h.score());
        }
        return new Searched(f.withMatchedIds(new ArrayList<>(scores.keySet())), scores);
    }

    @Override
    @Transactional(readOnly = true)
    public AuctionListResponse markWatched(AuctionListResponse response, Long viewerId) {
        if (viewerId == null || response.items().isEmpty()) {
            return response;
        }
        Set<Long> watched = new java.util.HashSet<>(auctionRepository.findWatchedAuctionIds(viewerId));
        if (watched.isEmpty()) {
            return response;
        }
        List<AuctionListItemResponse> items = response.items().stream()
                .map(i -> i.withWatchlisted(watched.contains(PublicId.parse(PublicId.AUCTION, i.auctionId()))))
                .toList();
        return new AuctionListResponse(items, response.page(), response.pageSize(), response.total());
    }

    @Override
    @Transactional(readOnly = true)
    public AuctionListResponse watchlist(Long userId, String tab, int page, int pageSize) {
        AuctionListFilter base = toFilter(tab, null, null, null, null, null, null, page, pageSize);
        AuctionListFilter filter = new AuctionListFilter(base.tab(), base.keywords(), null, null, null, null, base.sort(),
                base.page(), base.pageSize(), null, auctionRepository.findWatchedAuctionIds(userId), null);
        ListPage result = auctionRepository.searchLiveAuctions(filter, OffsetDateTime.now(ZoneOffset.UTC));
        List<AuctionListItemResponse> items = toItems(result.rows()).stream().map(i -> i.withWatchlisted(true)).toList();
        return new AuctionListResponse(items, filter.page(), filter.pageSize(), result.total());
    }

    @Override
    @Transactional(readOnly = true)
    public AuctionTabCountsResponse countTabs(String keyword, String categoryId,
                                              BigDecimal minPrice, BigDecimal maxPrice, String condition, String serviceType) {
        AuctionListFilter base = toFilter(null, keyword, categoryId, minPrice, maxPrice, condition, null, 1, 1);
        AuctionListFilter filter = new AuctionListFilter(base.tab(), base.keywords(), base.categoryId(), base.minPrice(), base.maxPrice(),
                base.condition(), base.sort(), base.page(), base.pageSize(), null, null, serviceType(serviceType));
        TabCounts c = auctionRepository.countByTab(applyKeywordSearch(filter).filter(), OffsetDateTime.now(ZoneOffset.UTC));
        return new AuctionTabCountsResponse(c.liveNow(), c.endingSoon(), c.upcoming(), c.mostPopular(), c.ended());
    }

    @Override
    @Transactional(readOnly = true)
    public AuctionPriceRangeResponse priceRange(String tab, String keyword, String categoryId, String condition) {
        AuctionListFilter filter = toFilter(tab, keyword, categoryId, null, null, condition, null, 1, 1);
        PriceRange r = auctionRepository.priceRange(applyKeywordSearch(filter).filter(), OffsetDateTime.now(ZoneOffset.UTC));
        return new AuctionPriceRangeResponse(r.minPrice(), r.maxPrice(), r.total());
    }

    @Override
    @Transactional(readOnly = true)
    public RecentResultsResponse recentResults(int limit) {
        if (limit < 1 || limit > MAX_RECENT_RESULTS) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid limit");
        }
        List<Auction> auctions = auctionRepository.findRecentRealized(PageRequest.of(0, limit));
        if (auctions.isEmpty()) {
            return new RecentResultsResponse(List.of());
        }
        Set<Long> productIds = auctions.stream()
                .map(a -> a.getProduct().getProductId())
                .collect(Collectors.toSet());
        Map<Long, String> images = new HashMap<>();
        for (ProductImage img : productImageRepository.findByProductIds(productIds)) {
            images.putIfAbsent(img.getProduct().getProductId(), img.getImageUrl()); // ảnh chính đứng đầu
        }
        List<RecentResultItemResponse> items = auctions.stream().map(a -> {
            Product product = a.getProduct();
            OffsetDateTime soldAt = a.getClosedAt() != null ? a.getClosedAt() : a.getEndTime();
            return new RecentResultItemResponse(
                    PublicId.format(PublicId.AUCTION, a.getAuctionId()),
                    PublicId.format(PublicId.PRODUCT, product.getProductId()),
                    String.format(Locale.ROOT, "%03d", a.getAuctionId()),
                    product.getProductName(),
                    product.getCategory().getCategoryName(),
                    product.getDescription(),
                    images.get(product.getProductId()),
                    a.getHammerPrice(),
                    soldAt.toInstant());
        }).toList();
        return new RecentResultsResponse(items);
    }

    @Override
    @Transactional(readOnly = true)
    public AuctionDetailResponse auctionDetail(String auctionId) {
        Long id = PublicId.parse(PublicId.AUCTION, auctionId);
        if (id == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid auctionId");
        }
        Auction a = auctionRepository.findAllWithProductByIdIn(List.of(id)).stream()
                .filter(x -> !x.isHiddenFromBuyers()) // phiên chưa được duyệt không mở cho người mua
                .findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Auction not found"));
        Product product = a.getProduct();

        BigDecimal highestBid = auctionRepository.findBidStatsForAuctions(List.of(id)).stream()
                .findFirst()
                .map(AuctionBidStatView::getHighestBid)
                .orElse(null);
        BigDecimal currentPrice = AUCTION_ENDED.equals(a.getStatus()) && a.getHammerPrice() != null
                ? a.getHammerPrice()
                : highestBid != null ? highestBid : a.getStartPrice();

        Inventory owner = inventoryRepository.findByProductWithWarehouse(product.getProductId()).stream()
                .findFirst()
                .orElse(null);

        java.util.List<String> warehousePhotos = warehousePhotos(a.getAuctionId());
        return new AuctionDetailResponse(
                PublicId.format(PublicId.AUCTION, a.getAuctionId()),
                PublicId.format(PublicId.PRODUCT, product.getProductId()),
                owner != null ? PublicId.format(PublicId.USER, owner.getUser().getUserId()) : null,
                a.getStartPrice(),
                currentPrice,
                BidIncrements.of(a, currentPrice),
                a.getStatus(),
                a.getStartTime().toInstant(),
                a.getEndTime().toInstant(),
                String.format(Locale.ROOT, "%03d", a.getAuctionId()),
                product.getCategory().getCategoryName(),
                a.isPremium() && owner != null ? owner.getWarehouse().getWarehouseName() : null,
                0, // chưa có cột lưu số phút gia hạn anti-sniping
                !warehousePhotos.isEmpty(),
                warehousePhotos.isEmpty() ? null : "Đã kiểm tra tại kho Luna Cyana",
                warehousePhotos,
                a.isPremium() ? "PREMIUM" : "ONLINE",
                a.getSpotPrice(),
                a.getWinnerId() != null && a.isAwaitingSellerData(),
                a.getWinnerId() == null || paymentClock == null || "VOIDED".equals(a.getSettlementStatus()) ? null
                        : java.util.Optional.ofNullable(paymentClock.dueAt(a.paymentClockStart())).map(OffsetDateTime::toInstant).orElse(null),
                "VOIDED".equals(a.getSettlementStatus()));
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.backend.auction.service.WinnerPaymentClock paymentClock;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private org.springframework.jdbc.core.JdbcTemplate jdbc;

    /** Ảnh xác nhận của Operations cho lô Premium đã được Auction kiểm tra khớp (hoặc đã điều chỉnh báo giá) */
    @SuppressWarnings("unchecked")
    private java.util.List<String> warehousePhotos(long auctionId) {
        if (jdbc == null) {
            return java.util.List.of();
        }
        java.util.List<String> raw = jdbc.queryForList("""
                select o.photos::text from ops.inbound_order o join ops.consignment c on c.consignment_id = o.consignment_id
                where c.auction_id = ? and c.service_type = 'PREMIUM' and o.status = 'RECEIVED'
                  and c.premium_check_decision in ('MATCH', 'ADJUST')""", String.class, auctionId);
        if (raw.isEmpty() || raw.get(0) == null) {
            return java.util.List.of();
        }
        java.util.List<java.util.Map<String, Object>> photos = new tools.jackson.databind.ObjectMapper().readValue(raw.get(0), java.util.List.class);
        return photos.stream().map(ph -> String.valueOf(ph.get("url"))).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public HomeStatsResponse homeStats() {
        return new HomeStatsResponse(
                auctionRepository.sumRealizedHammer(),
                auctionRepository.countRealized(),
                auctionRepository.countDistinctBidders());
    }

    @Override
    @Transactional(readOnly = true)
    public AuctionListResponse trendingLots(int limit) {
        if (limit < 1 || limit > MAX_TRENDING_LOTS) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid limit");
        }
        List<AuctionListItemResponse> items = toItems(auctionRepository.searchTrending(limit)); // giữ nguyên thứ tự điểm giảm dần
        return new AuctionListResponse(items, 1, limit, items.size());
    }

    @Override
    @Transactional
    public void recordView(Long userId, String auctionId) {
        Long id = PublicId.parse(PublicId.AUCTION, auctionId);
        if (id == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid auctionId");
        }
        boolean visible = auctionRepository.findById(id)
                .filter(a -> !a.isHiddenFromBuyers()) // phiên chưa được duyệt không mở cho người mua
                .isPresent();
        if (!visible) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Auction not found");
        }
        auctionRepository.recordViewIfNew(userId, id, VIEW_DEDUP_MINUTES);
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
        List<String> keywords = parseKeywords(keyword);
        // Có từ khoá mà không chọn cách sắp -> liên quan nhất; không có từ khoá thì RELEVANCE = ENDING_SOONEST
        if (s == null || (s == AuctionListFilter.Sort.RELEVANCE && keywords.isEmpty())) {
            s = keywords.isEmpty() ? AuctionListFilter.Sort.ENDING_SOONEST : AuctionListFilter.Sort.RELEVANCE;
        }
        return new AuctionListFilter(
                parseEnum(AuctionListFilter.Tab.class, tab),
                keywords,
                category,
                minPrice,
                maxPrice,
                parseEnum(AuctionListFilter.Condition.class, condition),
                s,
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
    /** service_type của bộ lọc: PREMIUM / ONLINE (không phân biệt hoa thường), trống = mọi loại, sai = 400 */
    private static String serviceType(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String v = raw.trim().toUpperCase(Locale.ROOT);
        if (!v.equals("PREMIUM") && !v.equals("ONLINE")) {
            throw invalidFilter();
        }
        return v;
    }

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
                    false, // cờ theo dõi đặt theo người xem ở markWatched
                    a.isPremium() ? "PREMIUM" : "ONLINE");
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
